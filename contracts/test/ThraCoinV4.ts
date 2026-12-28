import { expect } from "chai";
import { network } from "hardhat";
import { anyValue } from "@nomicfoundation/hardhat-ethers-chai-matchers/withArgs";

const { ethers, networkHelpers } = await network.create();

const REWARD = 10n;
const INTERVAL = 90n * 24n * 60n * 60n;
const Role = { None: 0n, Hospital: 1n, Store: 2n };
const id = (n: number) => ethers.zeroPadValue(ethers.toBeHex(n), 32);

const APPROVALS = {
  DonationApproval: [
    { name: "donationId", type: "bytes32" },
    { name: "hospital", type: "address" },
    { name: "donor", type: "address" },
    { name: "deadline", type: "uint256" },
  ],
  SaleApproval: [
    { name: "saleId", type: "bytes32" },
    { name: "donor", type: "address" },
    { name: "store", type: "address" },
    { name: "amount", type: "uint256" },
    { name: "deadline", type: "uint256" },
  ],
};
type Signer = Awaited<ReturnType<typeof ethers.getSigners>>[number];
type Coin = Awaited<ReturnType<typeof deploy>>["coin"];
const app = ethers.Wallet.createRandom();
const randomId = () => ethers.hexlify(ethers.randomBytes(32));
const LATER = 2n ** 40n;

/** What the app's server signs after its own checks. */
async function approve(
  coin: { getAddress(): Promise<string> },
  type: keyof typeof APPROVALS,
  value: Record<string, unknown>,
  by: { signTypedData: typeof app.signTypedData } = app,
) {
  const domain = {
    name: "ThraCoin",
    version: "1",
    chainId: (await ethers.provider.getNetwork()).chainId,
    verifyingContract: await coin.getAddress(),
  };
  return by.signTypedData(domain, { [type]: APPROVALS[type] }, value);
}
async function donationArgs(coin: Coin, hospital: string, donationId: string, donor: string) {
  const value = { donationId, hospital, donor, deadline: LATER };
  return [donationId, donor, LATER, await approve(coin, "DonationApproval", value)] as const;
}
async function saleArgs(coin: Coin, donor: string, store: string, amount: bigint, saleId = randomId()) {
  const value = { saleId, donor, store, amount, deadline: LATER };
  return [saleId, store, amount, LATER, await approve(coin, "SaleApproval", value)] as const;
}
const record = async (coin: Coin, hospital: Signer, donationId: string, donor: string) =>
  coin.connect(hospital).recordDonation(...(await donationArgs(coin, hospital.address, donationId, donor)));
const pay = async (coin: Coin, donor: Signer, store: string, amount: bigint) =>
  coin.connect(donor).redeem(...(await saleArgs(coin, donor.address, store, amount)));

async function deploy() {
  const [ministry, hospital, hospital2, store, donor, donor2, stranger] =
    await ethers.getSigners();
  const coin = await ethers.deployContract("ThraCoinV4", [
    ministry.address,
    app.address,
    REWARD,
    INTERVAL,
  ]);
  await coin.addHospital(hospital.address);
  await coin.addHospital(hospital2.address);
  await coin.addStore(store.address);
  await coin.mintToHospital(hospital.address, 100n);
  await coin.mintToHospital(hospital2.address, 100n);
  return { coin, ministry, hospital, hospital2, store, donor, donor2, stranger };
}

async function deployWithDonation() {
  const ctx = await deploy();
  await record(ctx.coin, ctx.hospital, id(1), ctx.donor.address);
  await ctx.coin.connect(ctx.donor).confirmDonation(id(1));
  return ctx;
}

const load = () => networkHelpers.loadFixture(deploy);
const loadDonated = () => networkHelpers.loadFixture(deployWithDonation);

describe("ThraCoinV4", function () {
  it("runs the full journey from mint to paid claim", async function () {
    const { coin, hospital, store, donor } = await load();

    await expect(record(coin, hospital, id(1), donor.address))
      .to.emit(coin, "DonationRecorded")
      .withArgs(id(1), hospital.address, donor.address, REWARD);
    expect(await coin.balanceOf(donor.address)).to.equal(0n);
    expect(await coin.balanceOf(hospital.address)).to.equal(90n);
    await expect(coin.connect(donor).confirmDonation(id(1)))
      .to.emit(coin, "DonationConfirmed")
      .withArgs(id(1), donor.address, REWARD);
    expect(await coin.balanceOf(donor.address)).to.equal(REWARD);

    await expect(pay(coin, donor, store.address, 6n))
      .to.emit(coin, "Redeemed")
      .withArgs(donor.address, store.address, 6n, anyValue);

    await expect(coin.connect(store).claimReimbursement(6n))
      .to.emit(coin, "ClaimOpened")
      .withArgs(1n, store.address, 6n);
    expect(await coin.totalSupply()).to.equal(194n);

    await expect(coin.markClaimPaid(1n)).to.emit(coin, "ClaimPaid").withArgs(1n);
    expect((await coin.claims(1n)).paid).to.equal(true);
  });

  describe("ministry", function () {
    it("is the only account that can use ministry functions", async function () {
      const { coin, stranger } = await load();
      const c = coin.connect(stranger);
      const a = stranger.address;
      const calls = [
        () => c.addHospital(a),
        () => c.removeHospital(a),
        () => c.addStore(a),
        () => c.removeStore(a),
        () => c.mintToHospital(a, 1n),
        () => c.markClaimPaid(1n),
        () => c.refuseClaim(1n),
        () => c.setDonationReward(1n),
        () => c.setMinDonationInterval(1n),
        () => c.setApprover(a),
        () => c.moveWallet(a, a),
      ];
      for (const call of calls) {
        await expect(call()).to.be.revertedWithCustomError(coin, "OwnableUnauthorizedAccount");
      }
    });

    it("mints only to registered hospitals", async function () {
      const { coin, store, stranger } = await load();
      for (const account of [store, stranger]) {
        await expect(
          coin.mintToHospital(account.address, 1n),
        ).to.be.revertedWithCustomError(coin, "WrongRole");
      }
    });

    it("burns unused coins when removing a hospital, which can no longer record", async function () {
      const { coin, hospital, donor } = await load();
      await coin.removeHospital(hospital.address);
      expect(await coin.balanceOf(hospital.address)).to.equal(0n);
      expect(await coin.roleOf(hospital.address)).to.equal(Role.None);
      await expect(
        record(coin, hospital, id(1), donor.address),
      ).to.be.revertedWithCustomError(coin, "WrongRole");
    });

    it("opens a claim for coins held by a removed store", async function () {
      const { coin, store, donor } = await loadDonated();
      await pay(coin, donor, store.address, REWARD);
      await coin.removeStore(store.address);
      expect(await coin.balanceOf(store.address)).to.equal(0n);
      const claim = await coin.claims(1n);
      expect(claim.store).to.equal(store.address);
      expect(claim.amount).to.equal(REWARD);
    });

    it("gives an account only one part to play", async function () {
      const { coin, ministry, hospital, store, donor } = await loadDonated();
      for (const account of [ministry, hospital, store, donor]) {
        await expect(coin.addStore(account.address)).to.be.revertedWithCustomError(
          coin,
          "AccountNotEligible",
        );
      }
    });

    it("cannot pay a claim twice or pay one that does not exist", async function () {
      const { coin, store, donor } = await loadDonated();
      await pay(coin, donor, store.address, 5n);
      await coin.connect(store).claimReimbursement(5n);
      await coin.markClaimPaid(1n);
      for (const claimId of [1n, 2n]) {
        await expect(coin.markClaimPaid(claimId)).to.be.revertedWithCustomError(
          coin,
          "ClaimNotPayable",
        );
      }
    });

    it("hands over in two steps, never to a hospital, and cannot be abandoned", async function () {
      const { coin, ministry, hospital, stranger } = await load();
      await expect(coin.renounceOwnership()).to.be.revertedWithCustomError(
        coin,
        "MinistryRequired",
      );

      await coin.transferOwnership(hospital.address);
      await expect(coin.connect(hospital).acceptOwnership()).to.be.revertedWithCustomError(
        coin,
        "AccountNotEligible",
      );

      await coin.transferOwnership(stranger.address);
      expect(await coin.owner()).to.equal(ministry.address);
      await coin.connect(stranger).acceptOwnership();
      expect(await coin.owner()).to.equal(stranger.address);
    });
  });

  describe("donations", function () {
    it("can only be recorded by a hospital", async function () {
      const { coin, ministry, store, donor, stranger } = await load();
      for (const account of [ministry, store, stranger]) {
        await expect(
          record(coin, account, id(1), donor.address),
        ).to.be.revertedWithCustomError(coin, "WrongRole");
      }
    });

    it("rejects a reused donation ID, even from another hospital", async function () {
      const { coin, hospital2, donor2 } = await loadDonated();
      await expect(
        record(coin, hospital2, id(1), donor2.address),
      ).to.be.revertedWithCustomError(coin, "DonationAlreadyRecorded");
    });

    it("enforces the waiting period across all hospitals", async function () {
      const { coin, hospital2, donor } = await loadDonated();
      const allowedAt = (await coin.lastDonationAt(donor.address)) + INTERVAL;

      await networkHelpers.time.setNextBlockTimestamp(allowedAt - 1n);
      await expect(record(coin, hospital2, id(2), donor.address))
        .to.be.revertedWithCustomError(coin, "DonatedTooRecently")
        .withArgs(allowedAt);

      await networkHelpers.time.increaseTo(allowedAt);
      await record(coin, hospital2, id(2), donor.address);
      await coin.connect(donor).confirmDonation(id(2));
      expect(await coin.balanceOf(donor.address)).to.equal(REWARD * 2n);
    });

    it("cannot reward the ministry, hospitals or stores", async function () {
      const { coin, ministry, hospital, hospital2, store } = await load();
      for (const account of [ministry, hospital, hospital2, store]) {
        await expect(
          record(coin, hospital, id(1), account.address),
        ).to.be.revertedWithCustomError(coin, "AccountNotEligible");
      }
    });

    it("fails without recording anything when the hospital is out of coins", async function () {
      const { coin, hospital, donor } = await load();
      await coin.setDonationReward(101n);
      await expect(
        record(coin, hospital, id(1), donor.address),
      ).to.be.revertedWithCustomError(coin, "ERC20InsufficientBalance");
      expect(await coin.lastDonationAt(donor.address)).to.equal(0n);
    });
  });

  describe("spending", function () {
    it("blocks trading coins between accounts", async function () {
      const { coin, donor, donor2 } = await loadDonated();
      const c = coin.connect(donor);
      await expect(c.transfer(donor2.address, 1n)).to.be.revertedWithCustomError(
        coin,
        "TransfersDisabled",
      );
      await expect(c.approve(donor2.address, 1n)).to.be.revertedWithCustomError(
        coin,
        "TransfersDisabled",
      );
      await expect(
        coin.connect(donor2).transferFrom(donor.address, donor2.address, 1n),
      ).to.be.revertedWithCustomError(coin, "TransfersDisabled");
    });

    it("redeems only at stores and only up to the donor's balance", async function () {
      const { coin, store, donor, donor2 } = await loadDonated();
      await expect(
        pay(coin, donor, donor2.address, 1n),
      ).to.be.revertedWithCustomError(coin, "WrongRole");
      await expect(
        pay(coin, donor, store.address, REWARD + 1n),
      ).to.be.revertedWithCustomError(coin, "ERC20InsufficientBalance");
    });

    it("does not let hospitals spend coins meant for donors", async function () {
      const { coin, hospital, store } = await load();
      await expect(
        pay(coin, hospital, store.address, 1n),
      ).to.be.revertedWithCustomError(coin, "WrongRole");
    });

    it("lets only stores claim, and only for coins they hold", async function () {
      const { coin, store, donor } = await loadDonated();
      await expect(
        coin.connect(donor).claimReimbursement(1n),
      ).to.be.revertedWithCustomError(coin, "WrongRole");
      await expect(
        coin.connect(store).claimReimbursement(1n),
      ).to.be.revertedWithCustomError(coin, "ERC20InsufficientBalance");
    });
  });

  describe("actions confirmed in the app", function () {
    const SESSION = {
      Session: [
        { name: "notice", type: "string" },
        { name: "site", type: "string" },
        { name: "wallet", type: "address" },
        { name: "key", type: "address" },
        { name: "expires", type: "uint256" },
        { name: "nonce", type: "bytes32" },
      ],
    };
    const REQUEST = {
      Request: [
        { name: "wallet", type: "address" },
        { name: "data", type: "bytes" },
        { name: "deadline", type: "uint256" },
        { name: "salt", type: "bytes32" },
      ],
    };

    async function pass() {
      const ctx = await loadDonated();
      const { coin, donor, store, stranger } = ctx;
      const key = ethers.Wallet.createRandom();
      const now = await networkHelpers.time.latest();
      const domain = {
        name: "ThraCoin",
        version: "1",
        chainId: (await ethers.provider.getNetwork()).chainId,
        verifyingContract: await coin.getAddress(),
      };
      /** Signs a pass and a request. The options replace parts of them. */
      async function prepare(
        method: string,
        args: unknown[],
        { signer = donor, by = key as { signTypedData: typeof key.signTypedData }, session = {}, request = {} } = {},
      ) {
        const s = {
          notice: "Hello",
          site: "http://localhost",
          wallet: signer.address,
          key: key.address,
          expires: now + 1000,
          nonce: id(9),
          ...session,
        };
        const r = {
          wallet: signer.address,
          data: coin.interface.encodeFunctionData(method as "redeem", args as never),
          deadline: now + 500,
          salt: ethers.hexlify(ethers.randomBytes(32)),
          ...request,
        };
        return [
          s,
          await signer.signTypedData(domain, SESSION, s),
          r,
          await by.signTypedData(domain, REQUEST, r),
        ] as const;
      }
      return { ...ctx, coin: coin.connect(stranger), key, now, prepare, args: [...(await saleArgs(coin, donor.address, store.address, 4n))] };
    }

    it("acts for the wallet that signed, whoever sends it, and only once", async function () {
      const { coin, donor, store, prepare, args } = await pass();
      const call = await prepare("redeem", args);
      await expect(coin.execute(...call))
        .to.emit(coin, "Redeemed")
        .withArgs(donor.address, store.address, 4n, args[0]);
      expect(await coin.balanceOf(donor.address)).to.equal(6n);
      await expect(coin.execute(...call)).to.be.revertedWithCustomError(
        coin,
        "RequestAlreadyExecuted",
      );
    });

    it("works for the ministry, hospitals and stores", async function () {
      const { coin, ministry, hospital, donor2, store, prepare, args } = await pass();
      await coin.execute(...(await prepare("redeem", args)));
      await coin.execute(...(await prepare("claimReimbursement", [4n], { signer: store })));
      await coin.execute(...(await prepare("markClaimPaid", [1n], { signer: ministry })));
      expect((await coin.claims(1n)).paid).to.equal(true);
      await coin.execute(
        ...(await prepare(
          "recordDonation",
          [...(await donationArgs(coin, hospital.address, id(5), donor2.address))],
          { signer: hospital },
        )),
      );
      await coin.execute(...(await prepare("confirmDonation", [id(5)], { signer: donor2 })));
      expect((await coin.donations(id(5))).hospital).to.equal(hospital.address);
    });

    it("gives no more rights than the wallet has, and passes on the reason", async function () {
      const { coin, hospital, store, donor, prepare } = await pass();
      const mint = await prepare("mintToHospital", [hospital.address, 1n]);
      await expect(coin.execute(...mint))
        .to.be.revertedWithCustomError(coin, "OwnableUnauthorizedAccount")
        .withArgs(donor.address);
      const tooMuch = await prepare("redeem", [
        ...(await saleArgs(coin, donor.address, store.address, 11n)),
      ]);
      await expect(coin.execute(...tooMuch)).to.be.revertedWithCustomError(
        coin,
        "ERC20InsufficientBalance",
      );
    });

    it("rejects expired, changed or wrongly signed passes and requests", async function () {
      const { coin, donor2, key, now, prepare, args } = await pass();
      const other = ethers.Wallet.createRandom();
      const good = await prepare("redeem", args);
      const cases = [
        [await prepare("redeem", args, { session: { expires: now - 1 } }), "SessionExpired"],
        [[{ ...good[0], key: other.address }, good[1], good[2], good[3]], "InvalidSession"],
        [[{ ...good[0], expires: now + 9999 }, good[1], good[2], good[3]], "InvalidSession"],
        [[{ ...good[0], wallet: donor2.address }, good[1], good[2], good[3]], "InvalidSession"],
        [[good[0], "0x1234", good[2], good[3]], "InvalidSession"],
        [await prepare("redeem", args, { by: other }), "InvalidRequest"],
        [await prepare("redeem", args, { request: { deadline: now - 1 } }), "InvalidRequest"],
        [await prepare("redeem", args, { request: { wallet: donor2.address } }), "InvalidRequest"],
        [[good[0], good[1], { ...good[2], data: "0x12345678" }, good[3]], "InvalidRequest"],
        [[good[0], good[1], good[2], "0x"], "InvalidRequest"],
      ] as const;
      for (const [call, error] of cases) {
        await expect(
          coin.execute(...(call as unknown as typeof good)),
        ).to.be.revertedWithCustomError(coin, error);
      }
      expect(key.address).to.not.equal(other.address);
      await coin.execute(...good);
    });

    it("cannot give the ministry away or change the rules", async function () {
      const { coin, ministry, stranger, prepare } = await pass();
      for (const [method, args] of [
        ["transferOwnership", [stranger.address]],
        ["acceptOwnership", []],
        ["setDonationReward", [5n]],
        ["setMinDonationInterval", [5n]],
        ["setApprover", [stranger.address]],
      ] as const) {
        await expect(
          coin.execute(...(await prepare(method, [...args], { signer: ministry }))),
        ).to.be.revertedWithCustomError(coin, "DirectCallRequired");
      }
    });
  });

  describe("app approval", function () {
    it("is needed for a donation, for exactly this ID, hospital, donor and time", async function () {
      const { coin, ministry, hospital, hospital2, donor, donor2, stranger } = await load();
      const good = await donationArgs(coin, hospital.address, id(1), donor.address);
      const past = { donationId: id(1), hospital: hospital.address, donor: donor.address, deadline: 1n };
      const byOther = await approve(
        coin,
        "DonationApproval",
        { ...past, deadline: LATER },
        stranger as unknown as typeof app,
      );
      const cases = [
        [hospital, [id(2), good[1], good[2], good[3]]],
        [hospital, [good[0], donor2.address, good[2], good[3]]],
        [hospital, [good[0], good[1], good[2] + 1n, good[3]]],
        [hospital, [good[0], good[1], good[2], "0x"]],
        [hospital, [good[0], good[1], good[2], byOther]],
        [hospital, [good[0], good[1], 1n, await approve(coin, "DonationApproval", past)]],
        [hospital2, good],
      ] as unknown as [Signer, typeof good][];
      for (const [by, args] of cases) {
        await expect(coin.connect(by).recordDonation(...args)).to.be.revertedWithCustomError(
          coin,
          "InvalidApproval",
        );
      }
      await coin.connect(hospital).recordDonation(...good);
      expect(ministry.address).to.equal(await coin.owner());
    });

    it("is needed for a payment, which works only once", async function () {
      const { coin, store, donor } = await loadDonated();
      const good = await saleArgs(coin, donor.address, store.address, 3n);
      const c = coin.connect(donor);
      for (const args of [
        [randomId(), good[1], good[2], good[3], good[4]],
        [good[0], good[1], 4n, good[3], good[4]],
        [good[0], good[1], good[2], good[3], "0x"],
      ] as unknown as (typeof good)[]) {
        await expect(c.redeem(...args)).to.be.revertedWithCustomError(coin, "InvalidApproval");
      }
      await c.redeem(...good);
      await expect(c.redeem(...good)).to.be.revertedWithCustomError(coin, "SaleAlreadyPaid");
    });

    it("stops working for an old key when the ministry replaces it", async function () {
      const { coin, hospital, donor, stranger } = await load();
      const old = await donationArgs(coin, hospital.address, id(1), donor.address);
      await coin.setApprover(stranger.address);
      await expect(
        coin.connect(hospital).recordDonation(...old),
      ).to.be.revertedWithCustomError(coin, "InvalidApproval");
    });

    it("gives the app's key no rights of its own", async function () {
      const { coin, donor, stranger } = await load();
      await coin.setApprover(stranger.address);
      const value = { donationId: id(1), hospital: stranger.address, donor: donor.address, deadline: LATER };
      const own = await approve(coin, "DonationApproval", value, stranger as unknown as typeof app);
      await expect(
        coin.connect(stranger).recordDonation(id(1), donor.address, LATER, own),
      ).to.be.revertedWithCustomError(coin, "WrongRole");
    });
  });

  describe("confirming a donation", function () {
    it("is only for the donor, and only once", async function () {
      const { coin, hospital, donor, stranger } = await load();
      await record(coin, hospital, id(1), donor.address);
      for (const other of [hospital, stranger]) {
        await expect(coin.connect(other).confirmDonation(id(1))).to.be.revertedWithCustomError(
          coin,
          "WrongRole",
        );
      }
      await coin.connect(donor).confirmDonation(id(1));
      for (const call of ["confirmDonation", "cancelDonation"] as const) {
        for (const donationId of [id(1), id(2)]) {
          await expect(coin.connect(donor)[call](donationId)).to.be.revertedWithCustomError(
            coin,
            "DonationNotPending",
          );
        }
      }
    });

    it("can be refused, which undoes the donation and its waiting period", async function () {
      const { coin, hospital, donor, donor2, stranger } = await load();
      await record(coin, hospital, id(1), donor.address);
      await expect(coin.connect(stranger).cancelDonation(id(1))).to.be.revertedWithCustomError(
        coin,
        "WrongRole",
      );
      await expect(coin.connect(donor).cancelDonation(id(1)))
        .to.emit(coin, "DonationCancelled")
        .withArgs(id(1), donor.address);
      expect(await coin.balanceOf(hospital.address)).to.equal(100n);
      expect(await coin.lastDonationAt(donor.address)).to.equal(0n);

      // The hospital corrects the wallet, with the same ID.
      await record(coin, hospital, id(1), donor2.address);
      await coin.connect(hospital).cancelDonation(id(1));
      expect(await coin.balanceOf(await coin.getAddress())).to.equal(0n);
    });

    it("keeps earlier and later donations when one is cancelled", async function () {
      const { coin, hospital, hospital2, donor } = await loadDonated();
      const first = await coin.lastDonationAt(donor.address);
      await networkHelpers.time.increase(INTERVAL);
      await record(coin, hospital, id(2), donor.address);
      await coin.connect(donor).cancelDonation(id(2));
      expect(await coin.lastDonationAt(donor.address)).to.equal(first);

      await record(coin, hospital, id(2), donor.address);
      await networkHelpers.time.increase(INTERVAL);
      await record(coin, hospital2, id(3), donor.address);
      const last = await coin.lastDonationAt(donor.address);
      await coin.connect(hospital).cancelDonation(id(2));
      expect(await coin.lastDonationAt(donor.address)).to.equal(last);
    });

    it("still works after the hospital was removed, and cancelling then burns the coins", async function () {
      const { coin, hospital, donor, donor2 } = await load();
      await record(coin, hospital, id(1), donor.address);
      await record(coin, hospital, id(2), donor2.address);
      await coin.removeHospital(hospital.address);
      await coin.connect(donor).confirmDonation(id(1));
      expect(await coin.balanceOf(donor.address)).to.equal(REWARD);
      await coin.connect(donor2).cancelDonation(id(2));
      expect(await coin.balanceOf(hospital.address)).to.equal(0n);
      expect(await coin.totalSupply()).to.equal(100n + REWARD);
    });
  });

  describe("a lost wallet", function () {
    it("moves coins, the waiting period and unconfirmed donations to the new one", async function () {
      const { coin, hospital, store, donor, donor2 } = await loadDonated();
      await networkHelpers.time.increase(INTERVAL);
      await record(coin, hospital, id(2), donor.address);
      const last = await coin.lastDonationAt(donor.address);
      await expect(coin.moveWallet(donor.address, donor2.address))
        .to.emit(coin, "WalletMoved")
        .withArgs(donor.address, donor2.address, REWARD);
      expect(await coin.lastDonationAt(donor2.address)).to.equal(last);

      // The old wallet is useless to whoever has it.
      for (const call of ["confirmDonation", "cancelDonation"] as const) {
        await expect(coin.connect(donor)[call](id(2))).to.be.revertedWithCustomError(
          coin,
          "WrongRole",
        );
      }
      await expect(pay(coin, donor, store.address, 1n)).to.be.revertedWithCustomError(
        coin,
        "ERC20InsufficientBalance",
      );
      await expect(record(coin, hospital, id(3), donor.address)).to.be.revertedWithCustomError(
        coin,
        "AccountNotEligible",
      );
      await expect(record(coin, hospital, id(3), donor2.address)).to.be.revertedWithCustomError(
        coin,
        "DonatedTooRecently",
      );

      await coin.connect(donor2).confirmDonation(id(2));
      expect(await coin.balanceOf(donor2.address)).to.equal(REWARD * 2n);
      await pay(coin, donor2, store.address, 15n);
    });

    it("can be moved again, but never back or into a used wallet", async function () {
      const { coin, ministry, hospital, store, donor, donor2, stranger } = await loadDonated();
      await record(coin, hospital, id(2), donor2.address);
      const refused = [
        [donor, donor],
        [donor, donor2], // Already donated.
        [donor, hospital],
        [donor, ministry],
        [hospital, stranger],
        [store, stranger],
        [ministry, stranger],
      ];
      const move = (from: { address: string }, to: { address: string }) =>
        coin.moveWallet(from.address, to.address);
      for (const [from, to] of refused) {
        await expect(move(from, to)).to.be.revertedWithCustomError(coin, "AccountNotEligible");
      }
      await expect(
        coin.moveWallet(donor.address, await coin.getAddress()),
      ).to.be.revertedWithCustomError(coin, "AccountNotEligible");

      const third = ethers.Wallet.createRandom();
      await move(donor, stranger);
      await expect(move(donor, third)).to.be.revertedWithCustomError(coin, "AccountNotEligible");
      await expect(move(stranger, donor)).to.be.revertedWithCustomError(coin, "AccountNotEligible");
      await move(stranger, third);
      expect(await coin.balanceOf(third.address)).to.equal(REWARD);
    });
  });

  it("keeps coins equal to what everyone holds", async function () {
    const { coin, hospital, hospital2, store, donor, donor2 } = await loadDonated();
    await record(coin, hospital, id(2), donor2.address);
    await pay(coin, donor, store.address, 4n);
    const holders = [hospital, hospital2, store, donor, donor2].map(({ address }) => address);
    let sum = 0n;
    for (const holder of [...holders, await coin.getAddress()]) sum += await coin.balanceOf(holder);
    expect(await coin.totalSupply()).to.equal(sum);
    expect(await coin.balanceOf(await coin.getAddress())).to.equal(REWARD);
  });

  it("rejects zero values", async function () {
    const { coin, hospital, store, donor } = await loadDonated();
    const calls = [
      () => coin.mintToHospital(hospital.address, 0n),
      () => coin.setDonationReward(0n),
      () => coin.setMinDonationInterval(0n),
      () => coin.setApprover(ethers.ZeroAddress),
      () => record(coin, hospital, ethers.ZeroHash, donor.address),
      () => pay(coin, donor, store.address, 0n),
      () => coin.connect(store).claimReimbursement(0n),
    ];
    for (const call of calls) {
      await expect(call()).to.be.revertedWithCustomError(coin, "ZeroValue");
    }
  });

  describe("refunds", function () {
    async function paid() {
      const ctx = await loadDonated();
      const args = await saleArgs(ctx.coin, ctx.donor.address, ctx.store.address, 6n);
      await ctx.coin.connect(ctx.donor).redeem(...args);
      return { ...ctx, args, saleId: args[0] };
    }

    it("give the donor the coins back once, and the sale cannot be paid again", async function () {
      const { coin, store, donor, args, saleId } = await paid();
      await expect(coin.connect(store).refund(saleId))
        .to.emit(coin, "Refunded")
        .withArgs(store.address, donor.address, 6n, saleId);
      expect(await coin.balanceOf(donor.address)).to.equal(REWARD);
      expect(await coin.balanceOf(store.address)).to.equal(0n);
      expect((await coin.sales(saleId)).store).to.equal(ethers.ZeroAddress);
      await expect(coin.connect(store).refund(saleId)).to.be.revertedWithCustomError(
        coin,
        "SaleNotRefundable",
      );
      await expect(coin.connect(donor).redeem(...args)).to.be.revertedWithCustomError(
        coin,
        "SaleAlreadyPaid",
      );
    });

    it("can be given only by the store that was paid", async function () {
      const { coin, ministry, hospital, store, donor, stranger, saleId } = await paid();
      for (const by of [ministry, hospital, donor, stranger]) {
        await expect(coin.connect(by).refund(saleId)).to.be.revertedWithCustomError(coin, "WrongRole");
      }
      await coin.addStore(stranger.address);
      for (const [by, sale] of [[stranger, saleId], [store, randomId()]] as const) {
        await expect(coin.connect(by).refund(sale)).to.be.revertedWithCustomError(
          coin,
          "SaleNotRefundable",
        );
      }
    });

    it("cannot use coins that the store already claimed", async function () {
      const { coin, store, saleId } = await paid();
      await coin.connect(store).claimReimbursement(6n);
      await expect(coin.connect(store).refund(saleId)).to.be.revertedWithCustomError(
        coin,
        "ERC20InsufficientBalance",
      );
    });

    it("go to the donor's new wallet if the old one was lost", async function () {
      const { coin, store, donor, donor2, saleId } = await paid();
      await coin.moveWallet(donor.address, donor2.address);
      await coin.connect(store).refund(saleId);
      expect(await coin.balanceOf(donor.address)).to.equal(0n);
      expect(await coin.balanceOf(donor2.address)).to.equal(REWARD);
    });
  });

  describe("refusing a claim", function () {
    async function claimed() {
      const ctx = await loadDonated();
      await pay(ctx.coin, ctx.donor, ctx.store.address, 6n);
      await ctx.coin.connect(ctx.store).claimReimbursement(6n);
      return ctx;
    }

    it("returns the coins, so that the store can claim again", async function () {
      const { coin, store } = await claimed();
      const supply = await coin.totalSupply();
      await expect(coin.refuseClaim(1n)).to.emit(coin, "ClaimRefused").withArgs(1n, 6n);
      expect(await coin.refusedClaims(1n)).to.equal(true);
      expect(await coin.balanceOf(store.address)).to.equal(6n);
      expect(await coin.totalSupply()).to.equal(supply + 6n);
      await coin.connect(store).claimReimbursement(6n);
      await expect(coin.markClaimPaid(2n)).to.emit(coin, "ClaimPaid").withArgs(2n);
    });

    it("is final, and works only for a claim that is still open", async function () {
      const { coin, store } = await claimed();
      await coin.refuseClaim(1n);
      await coin.connect(store).claimReimbursement(6n);
      await coin.markClaimPaid(2n);
      for (const call of [
        () => coin.refuseClaim(1n),
        () => coin.markClaimPaid(1n),
        () => coin.refuseClaim(2n),
        () => coin.refuseClaim(3n),
      ]) {
        await expect(call()).to.be.revertedWithCustomError(coin, "ClaimNotPayable");
      }
    });

    it("gives a removed store no coins", async function () {
      const { coin, store } = await claimed();
      await coin.removeStore(store.address);
      await expect(coin.refuseClaim(1n)).to.emit(coin, "ClaimRefused").withArgs(1n, 0n);
      expect(await coin.balanceOf(store.address)).to.equal(0n);
    });
  });
});
