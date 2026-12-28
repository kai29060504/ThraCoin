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
///   ministry mints to a hospital -> hospital rewards a donor
///   -> donor redeems at a store -> store claims reimbursement (coin is burned)
///
/// The contract owner is the ministry. Coins cannot be traded: ordinary ERC-20
/// transfers and approvals always revert.
///
/// People can call the functions directly, or give the app a short pass (a Session) that lets a
/// key in their browser confirm actions. Anyone may then send those actions with `execute`.
///
/// Everything here is public. Never put names, blood types or medical data on-chain.
contract ThraCoin is ERC20, Ownable2Step, EIP712 {
    enum Role {
        None,
        Hospital,
        Store
    }

    struct Donation {
        address hospital;
        address donor;
        uint64 timestamp;
        uint256 reward;
    }

    struct Claim {
        address store;
        uint256 amount;
        bool paid;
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

    /// @notice Requests that were already carried out. Each one works only once.
    mapping(bytes32 requestHash => bool) public executed;

    mapping(address account => Role) public roleOf;
    mapping(bytes32 donationId => Donation) public donations;
    mapping(address donor => uint256 timestamp) public lastDonationAt;
    mapping(uint256 claimId => Claim) public claims;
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
    event Redeemed(address indexed donor, address indexed store, uint256 amount);
    event ClaimOpened(uint256 indexed claimId, address indexed store, uint256 amount);
    event ClaimPaid(uint256 indexed claimId);
    event DonationRewardChanged(uint256 reward);
    event MinDonationIntervalChanged(uint256 interval);

    error TransfersDisabled();
    error WrongRole(address account);
    error AccountNotEligible(address account);
    error DonationAlreadyRecorded(bytes32 donationId);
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

    constructor(address ministry, uint256 reward, uint256 interval)
        ERC20("ThraCoin", "THRA")
        Ownable(ministry)
        EIP712("ThraCoin", "1")
    {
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
        Claim storage claim = claims[claimId];
        if (claim.store == address(0) || claim.paid) revert ClaimNotPayable(claimId);
        claim.paid = true;
        emit ClaimPaid(claimId);
    }

    function setDonationReward(uint256 reward) external onlyDirect onlyOwner {
        _setDonationReward(reward);
    }

    function setMinDonationInterval(uint256 interval) external onlyDirect onlyOwner {
        _setMinDonationInterval(interval);
    }

    // --- Hospital ---

    /// @notice Records a verified donation and rewards the donor from the hospital's coins.
    /// @param donationId A random ID. Do not derive it from personal data: such hashes can be guessed.
    function recordDonation(bytes32 donationId, address donor) external onlyRole(Role.Hospital) {
        if (donationId == bytes32(0)) revert ZeroValue();
        if (roleOf[donor] != Role.None || donor == owner()) revert AccountNotEligible(donor);
        if (donations[donationId].hospital != address(0)) {
            revert DonationAlreadyRecorded(donationId);
        }

        uint256 last = lastDonationAt[donor];
        if (last != 0 && block.timestamp < last + minDonationInterval) {
            revert DonatedTooRecently(last + minDonationInterval);
        }

        uint256 reward = donationReward;
        donations[donationId] = Donation(_msgSender(), donor, uint64(block.timestamp), reward);
        lastDonationAt[donor] = block.timestamp;
        _transfer(_msgSender(), donor, reward);
        emit DonationRecorded(donationId, _msgSender(), donor, reward);
    }

    // --- Donor ---

    /// @notice Spends the caller's coins at an approved store.
    function redeem(address store, uint256 amount) external onlyRole(Role.None) {
        if (roleOf[store] != Role.Store) revert WrongRole(store);
        if (amount == 0) revert ZeroValue();
        _transfer(_msgSender(), store, amount);
        emit Redeemed(_msgSender(), store, amount);
    }

    // --- Store ---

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
        if (
            account == address(0) || account == owner() || roleOf[account] != Role.None
                || balanceOf(account) != 0
        ) revert AccountNotEligible(account);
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
