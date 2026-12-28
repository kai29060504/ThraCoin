// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Address} from "@openzeppelin/contracts/utils/Address.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";

/// @title ThraCoin
/// @notice A thank-you point for verified blood donations.
///
/// Life of a coin:
///   ministry mints to a hospital -> hospital records a donation (the reward is set aside)
///   -> donor confirms it and gets the reward -> donor redeems at a store
///   -> store claims reimbursement (coin is burned), or refunds the donor
///   -> ministry pays the claim, or refuses it (the store gets the coins back)
///
/// The contract owner is the ministry. Coins cannot be traded: ordinary ERC-20
/// transfers and approvals always revert.
///
/// People can call the functions directly, or give the app a short pass (a Session) that lets a
/// key in their browser confirm actions. Anyone may then send those actions with `execute`.
///
/// Donations and payments also need an approval signed by the app (`approver`), so that nobody can
/// go around its checks. The approver can do nothing alone: the hospital or donor must act too.
///
/// Everything here is public. Never put names, blood types or medical data on-chain.
contract ThraCoinV4 is ERC20, Ownable2Step, EIP712 {
    enum Role {
        None,
        Hospital,
        Store
    }

    struct Donation {
        address hospital;
        address donor;
        uint64 timestamp;
        /// The donor's previous donation, in case this one is cancelled.
        uint64 previousAt;
        /// Whether the donor confirmed it and received the reward.
        bool confirmed;
        uint256 reward;
    }

    struct Claim {
        address store;
        uint256 amount;
        bool paid;
    }

    /// @notice A payment that the store can still refund.
    struct Sale {
        address donor;
        address store;
        uint256 amount;
    }

    /// @notice A pass, signed once by `wallet`, that lets `key` confirm actions until `expires`.
    struct Session {
        string notice;
        string site;
        address wallet;
        address key;
        uint256 expires;
        bytes32 nonce;
    }

    /// @notice One confirmed action, signed by the session's key. `data` is the function call.
    struct Request {
        address wallet;
        bytes data;
        uint256 deadline;
        bytes32 salt;
    }

    bytes32 private constant SESSION_TYPEHASH = keccak256(
        "Session(string notice,string site,address wallet,address key,uint256 expires,bytes32 nonce)"
    );
    bytes32 private constant REQUEST_TYPEHASH =
        keccak256("Request(address wallet,bytes data,uint256 deadline,bytes32 salt)");

    bytes32 private constant DONATION_TYPEHASH = keccak256(
        "DonationApproval(bytes32 donationId,address hospital,address donor,uint256 deadline)"
    );
    bytes32 private constant SALE_TYPEHASH = keccak256(
        "SaleApproval(bytes32 saleId,address donor,address store,uint256 amount,uint256 deadline)"
    );

    /// @notice The app's key. It approves donations and payments, and has no other rights.
    address public approver;
    /// @notice Sales that were already paid. Each one can be paid only once.
    mapping(bytes32 saleId => bool) public paidSales;
    /// @notice Payments by sale. A refunded sale is removed here, but can never be paid again.
    mapping(bytes32 saleId => Sale) public sales;
    /// @notice Where a donor's lost wallet was moved to. A moved wallet can no longer be used.
    mapping(address oldWallet => address) public movedTo;

    /// @notice Requests that were already carried out. Each one works only once.
    mapping(bytes32 requestHash => bool) public executed;

    mapping(address account => Role) public roleOf;
    mapping(bytes32 donationId => Donation) public donations;
    mapping(address donor => uint256 timestamp) public lastDonationAt;
    mapping(uint256 claimId => Claim) public claims;
    /// @notice Claims that the ministry refused to pay.
    mapping(uint256 claimId => bool) public refusedClaims;
    uint256 public claimCount;

    /// @notice Fixed reward per donation, whatever the volume given.
    uint256 public donationReward;
    /// @notice Minimum number of seconds between two donations by one donor.
    /// @dev This is the shortest wait for any donor. The longer wait for women is
    /// checked in the app, because storing it here would make a donor's sex public.
    uint256 public minDonationInterval;

    event RoleChanged(address indexed account, Role role);
    event DonationRecorded(
        bytes32 indexed donationId,
        address indexed hospital,
        address indexed donor,
        uint256 reward
    );
    event DonationConfirmed(bytes32 indexed donationId, address indexed donor, uint256 reward);
    event DonationCancelled(bytes32 indexed donationId, address indexed by);
    event Redeemed(
        address indexed donor, address indexed store, uint256 amount, bytes32 indexed saleId
    );
    event Refunded(
        address indexed store, address indexed donor, uint256 amount, bytes32 indexed saleId
    );
    event WalletMoved(address indexed oldWallet, address indexed newWallet, uint256 amount);
    event ApproverChanged(address approver);
    event ClaimOpened(uint256 indexed claimId, address indexed store, uint256 amount);
    event ClaimPaid(uint256 indexed claimId);
    event ClaimRefused(uint256 indexed claimId, uint256 returned);
    event DonationRewardChanged(uint256 reward);
    event MinDonationIntervalChanged(uint256 interval);

    error TransfersDisabled();
    error WrongRole(address account);
    error AccountNotEligible(address account);
    error DonationAlreadyRecorded(bytes32 donationId);
    error DonationNotPending(bytes32 donationId);
    error SaleAlreadyPaid(bytes32 saleId);
    error SaleNotRefundable(bytes32 saleId);
    error InvalidApproval();
    error DonatedTooRecently(uint256 allowedAt);
    error ZeroValue();
    error ClaimNotPayable(uint256 claimId);
    error MinistryRequired();
    error InvalidSession();
    error SessionExpired();
    error InvalidRequest();
    error RequestAlreadyExecuted();
    error DirectCallRequired();

    modifier onlyRole(Role role) {
        if (roleOf[_msgSender()] != role) revert WrongRole(_msgSender());
        _;
    }

    /// @dev For decisions too important for a pass: the wallet itself must send these.
    modifier onlyDirect() {
        if (msg.sender == address(this)) revert DirectCallRequired();
        _;
    }

    constructor(address ministry, address approver_, uint256 reward, uint256 interval)
        ERC20("ThraCoin", "THRA")
        Ownable(ministry)
        EIP712("ThraCoin", "1")
    {
        _setApprover(approver_);
        _setDonationReward(reward);
        _setMinDonationInterval(interval);
    }

    /// @notice Coins are whole points.
    function decimals() public pure override returns (uint8) {
        return 0;
    }

    // --- Actions confirmed in the app ---

    /// @notice Carries out an action for `session.wallet`. The sender only pays the network fee.
    function execute(
        Session calldata session,
        bytes calldata sessionSignature,
        Request calldata request,
        bytes calldata requestSignature
    ) external returns (bytes memory) {
        if (block.timestamp > session.expires) revert SessionExpired();
        bytes32 sessionHash = _hashTypedDataV4(
            keccak256(
                abi.encode(
                    SESSION_TYPEHASH,
                    keccak256(bytes(session.notice)),
                    keccak256(bytes(session.site)),
                    session.wallet,
                    session.key,
                    session.expires,
                    session.nonce
                )
            )
        );
        if (!_signedBy(session.wallet, sessionHash, sessionSignature)) revert InvalidSession();

        bytes32 requestHash = _hashTypedDataV4(
            keccak256(
                abi.encode(
                    REQUEST_TYPEHASH,
                    request.wallet,
                    keccak256(request.data),
                    request.deadline,
                    request.salt
                )
            )
        );
        if (
            request.wallet != session.wallet || block.timestamp > request.deadline
                || !_signedBy(session.key, requestHash, requestSignature)
        ) revert InvalidRequest();
        if (executed[requestHash]) revert RequestAlreadyExecuted();
        executed[requestHash] = true;

        // Calls this contract with the wallet's address added at the end. See _msgSender.
        return Address.functionCall(address(this), bytes.concat(request.data, bytes20(session.wallet)));
    }

    /// @dev Only `execute` makes this contract call itself, always with the wallet at the end.
    function _msgSender() internal view override returns (address) {
        if (msg.sender != address(this)) return msg.sender;
        return address(bytes20(msg.data[msg.data.length - 20:]));
    }

    function _signedBy(address signer, bytes32 hash, bytes calldata signature)
        private
        pure
        returns (bool)
    {
        (address recovered, ECDSA.RecoverError problem,) = ECDSA.tryRecoverCalldata(hash, signature);
        return problem == ECDSA.RecoverError.NoError && recovered == signer;
    }

    /// @dev Checks the app's signature. The caller is part of `structHash`.
    function _requireApproval(bytes32 structHash, uint256 deadline, bytes calldata approval)
        private
        view
    {
        if (
            block.timestamp > deadline
                || !_signedBy(approver, _hashTypedDataV4(structHash), approval)
        ) revert InvalidApproval();
    }

    // --- Ministry ---

    function addHospital(address account) external onlyOwner {
        _addRole(account, Role.Hospital);
    }

    /// @notice Removes a hospital and burns the coins it had not given out.
    function removeHospital(address account) external onlyOwner {
        _removeRole(account, Role.Hospital);
        _burn(account, balanceOf(account));
    }

    function addStore(address account) external onlyOwner {
        _addRole(account, Role.Store);
    }

    /// @notice Removes a store. Coins it already accepted become a claim, so it is still owed for them.
    function removeStore(address account) external onlyOwner {
        _removeRole(account, Role.Store);
        uint256 balance = balanceOf(account);
        if (balance > 0) _openClaim(account, balance);
    }

    function mintToHospital(address hospital, uint256 amount) external onlyOwner {
        if (roleOf[hospital] != Role.Hospital) revert WrongRole(hospital);
        if (amount == 0) revert ZeroValue();
        _mint(hospital, amount);
    }

    /// @notice Records that a claim was paid. The payment itself happens outside the blockchain.
    function markClaimPaid(uint256 claimId) external onlyOwner {
        Claim storage claim = _openClaimOf(claimId);
        claim.paid = true;
        emit ClaimPaid(claimId);
    }

    /// @notice Refuses to pay a claim, for good. The store gets the coins back, so that it can refund
    /// donors or claim again. A store that was removed gets none, because it can no longer use them.
    function refuseClaim(uint256 claimId) external onlyOwner {
        Claim storage claim = _openClaimOf(claimId);
        refusedClaims[claimId] = true;
        uint256 returned = roleOf[claim.store] == Role.Store ? claim.amount : 0;
        if (returned > 0) _mint(claim.store, returned);
        emit ClaimRefused(claimId, returned);
    }

    /// @notice Moves a donor's coins and waiting period to a new wallet, after checking who they are.
    /// The old wallet stops working, so whoever has it gains nothing.
    function moveWallet(address oldWallet, address newWallet) external onlyOwner {
        if (
            oldWallet == address(0) || oldWallet == address(this) || oldWallet == owner()
                || roleOf[oldWallet] != Role.None || movedTo[oldWallet] != address(0)
                || oldWallet == newWallet
        ) revert AccountNotEligible(oldWallet);
        _requireUnused(newWallet);

        movedTo[oldWallet] = newWallet;
        lastDonationAt[newWallet] = lastDonationAt[oldWallet];
        uint256 amount = balanceOf(oldWallet);
        _transfer(oldWallet, newWallet, amount);
        emit WalletMoved(oldWallet, newWallet, amount);
    }

    /// @notice Replaces the app's key, for example if it leaked.
    function setApprover(address account) external onlyDirect onlyOwner {
        _setApprover(account);
    }

    function setDonationReward(uint256 reward) external onlyDirect onlyOwner {
        _setDonationReward(reward);
    }

    function setMinDonationInterval(uint256 interval) external onlyDirect onlyOwner {
        _setMinDonationInterval(interval);
    }

    // --- Hospital ---

    /// @notice Records a donation and sets the reward aside until the donor confirms it.
    /// @param donationId A random ID. Do not derive it from personal data: such hashes can be guessed.
    /// @param approval The app's signature for this ID, hospital, donor and deadline.
    function recordDonation(
        bytes32 donationId,
        address donor,
        uint256 deadline,
        bytes calldata approval
    ) external onlyRole(Role.Hospital) {
        if (donationId == bytes32(0)) revert ZeroValue();
        if (!_canBeDonor(donor)) revert AccountNotEligible(donor);
        if (donations[donationId].hospital != address(0)) {
            revert DonationAlreadyRecorded(donationId);
        }
        address hospital = _msgSender();
        _requireApproval(
            keccak256(abi.encode(DONATION_TYPEHASH, donationId, hospital, donor, deadline)),
            deadline,
            approval
        );

        uint256 last = lastDonationAt[donor];
        if (last != 0 && block.timestamp < last + minDonationInterval) {
            revert DonatedTooRecently(last + minDonationInterval);
        }

        uint256 reward = donationReward;
        donations[donationId] =
            Donation(hospital, donor, uint64(block.timestamp), uint64(last), false, reward);
        lastDonationAt[donor] = block.timestamp;
        _transfer(hospital, address(this), reward);
        emit DonationRecorded(donationId, hospital, donor, reward);
    }

    // --- Donor ---

    /// @notice The donor confirms that they gave this blood, and receives the reward.
    function confirmDonation(bytes32 donationId) external {
        Donation storage donation = _pending(donationId);
        address donor = _currentWallet(donation.donor);
        if (_msgSender() != donor) revert WrongRole(_msgSender());
        if (!_canBeDonor(donor)) revert AccountNotEligible(donor);
        donation.confirmed = true;
        _transfer(address(this), donor, donation.reward);
        emit DonationConfirmed(donationId, donor, donation.reward);
    }

    /// @notice Undoes a donation that the donor has not confirmed, for example with a wrong wallet.
    /// Either the donor or the hospital can do this. The same ID can then be recorded again.
    function cancelDonation(bytes32 donationId) external {
        Donation memory donation = _pending(donationId);
        address donor = _currentWallet(donation.donor);
        address sender = _msgSender();
        if (sender != donor && sender != donation.hospital) revert WrongRole(sender);

        delete donations[donationId];
        // Only if no later donation counts already.
        if (lastDonationAt[donor] == donation.timestamp) {
            lastDonationAt[donor] = donation.previousAt;
        }
        if (roleOf[donation.hospital] == Role.Hospital) {
            _transfer(address(this), donation.hospital, donation.reward);
        } else {
            _burn(address(this), donation.reward);
        }
        emit DonationCancelled(donationId, sender);
    }

    /// @notice Spends the caller's coins at an approved store.
    /// @param saleId A random ID for this sale, which the app knows.
    /// @param approval The app's signature for this sale, donor, store, amount and deadline.
    function redeem(
        bytes32 saleId,
        address store,
        uint256 amount,
        uint256 deadline,
        bytes calldata approval
    ) external onlyRole(Role.None) {
        if (roleOf[store] != Role.Store) revert WrongRole(store);
        if (amount == 0 || saleId == bytes32(0)) revert ZeroValue();
        if (paidSales[saleId]) revert SaleAlreadyPaid(saleId);
        address donor = _msgSender();
        _requireApproval(
            keccak256(abi.encode(SALE_TYPEHASH, saleId, donor, store, amount, deadline)),
            deadline,
            approval
        );
        paidSales[saleId] = true;
        sales[saleId] = Sale(donor, store, amount);
        _transfer(donor, store, amount);
        emit Redeemed(donor, store, amount, saleId);
    }

    // --- Store ---

    /// @notice Gives a donor back what they paid for one sale, for example if the item is missing.
    function refund(bytes32 saleId) external onlyRole(Role.Store) {
        Sale memory sale = sales[saleId];
        address store = _msgSender();
        if (sale.store != store) revert SaleNotRefundable(saleId);
        address donor = _currentWallet(sale.donor);
        if (!_canBeDonor(donor)) revert AccountNotEligible(donor);
        delete sales[saleId];
        _transfer(store, donor, sale.amount);
        emit Refunded(store, donor, sale.amount, saleId);
    }

    /// @notice Burns accepted coins and opens a reimbursement claim with the ministry.
    function claimReimbursement(uint256 amount)
        external
        onlyRole(Role.Store)
        returns (uint256 claimId)
    {
        if (amount == 0) revert ZeroValue();
        return _openClaim(_msgSender(), amount);
    }

    // --- Restrictions on inherited functions ---

    function transfer(address, uint256) public pure override returns (bool) {
        revert TransfersDisabled();
    }

    function transferFrom(address, address, uint256) public pure override returns (bool) {
        revert TransfersDisabled();
    }

    function approve(address, uint256) public pure override returns (bool) {
        revert TransfersDisabled();
    }

    /// @dev Without a ministry, nobody could mint coins or manage hospitals.
    function renounceOwnership() public view override onlyOwner {
        revert MinistryRequired();
    }

    function transferOwnership(address newOwner) public override onlyDirect onlyOwner {
        super.transferOwnership(newOwner);
    }

    /// @dev The ministry must not also be a hospital, a store or a donor holding coins.
    function acceptOwnership() public override onlyDirect {
        _requireUnused(_msgSender());
        super.acceptOwnership();
    }

    // --- Internal ---

    function _requireUnused(address account) private view {
        if (!_canBeDonor(account) || balanceOf(account) != 0 || lastDonationAt[account] != 0) {
            revert AccountNotEligible(account);
        }
    }

    function _canBeDonor(address account) private view returns (bool) {
        return account != address(0) && account != address(this) && account != owner()
            && roleOf[account] == Role.None && movedTo[account] == address(0);
    }

    /// @dev Follows a donor's moves. This always ends, because a moved wallet is never a new one.
    function _currentWallet(address wallet) private view returns (address) {
        while (movedTo[wallet] != address(0)) wallet = movedTo[wallet];
        return wallet;
    }

    function _pending(bytes32 donationId) private view returns (Donation storage donation) {
        donation = donations[donationId];
        if (donation.hospital == address(0) || donation.confirmed) {
            revert DonationNotPending(donationId);
        }
    }

    /// @dev A claim that was neither paid nor refused.
    function _openClaimOf(uint256 claimId) private view returns (Claim storage claim) {
        claim = claims[claimId];
        if (claim.store == address(0) || claim.paid || refusedClaims[claimId]) {
            revert ClaimNotPayable(claimId);
        }
    }

    function _setApprover(address account) private {
        if (account == address(0)) revert ZeroValue();
        approver = account;
        emit ApproverChanged(account);
    }

    function _addRole(address account, Role role) private {
        _requireUnused(account);
        roleOf[account] = role;
        emit RoleChanged(account, role);
    }

    function _removeRole(address account, Role role) private {
        if (roleOf[account] != role) revert WrongRole(account);
        delete roleOf[account];
        emit RoleChanged(account, Role.None);
    }

    function _openClaim(address store, uint256 amount) private returns (uint256 claimId) {
        _burn(store, amount);
        claimId = ++claimCount;
        claims[claimId] = Claim(store, amount, false);
        emit ClaimOpened(claimId, store, amount);
    }

    function _setDonationReward(uint256 reward) private {
        if (reward == 0) revert ZeroValue();
        donationReward = reward;
        emit DonationRewardChanged(reward);
    }

    function _setMinDonationInterval(uint256 interval) private {
        if (interval == 0) revert ZeroValue();
        minDonationInterval = interval;
        emit MinDonationIntervalChanged(interval);
    }
}
