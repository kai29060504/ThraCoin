import { expect } from "chai";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

const REWARD = 10n;
const INTERVAL = 90n * 24n * 60n * 60n;
const Role = { None: 0n, Hospital: 1n, Store: 2n };
const id = (n: number) => ethers.zeroPadValue(ethers.toBeHex(n), 32);

async function deploy() {
  const [ministry, hospital, hospital2, store, donor, donor2, stranger] =
    await ethers.getSigners();
  const coin = await ethers.deployContract("ThraCoin", [ministry.address, REWARD, INTERVAL]);
  await coin.addHospital(hospital.address);
  await coin.addHospital(hospital2.address);
  await coin.addStore(store.address);
  await coin.mintToHospital(hospital.address, 100n);
  await coin.mintToHospital(hospital2.address, 100n);
  return { coin, ministry, hospital, hospital2, store, donor, donor2, stranger };
}

async function deployWithDonation() {
  const ctx = await deploy();
  await ctx.coin.connect(ctx.hospital).recordDonation(id(1), ctx.donor.address);
  return ctx;
}

const load = () => networkHelpers.loadFixture(deploy);
const loadDonated = () => networkHelpers.loadFixture(deployWithDonation);

describe("ThraCoin", function () {
  it("runs the full journey from mint to paid claim", async function () {
    const { coin, hospital, store, donor } = await load();

    await expect(coin.connect(hospital).recordDonation(id(1), donor.address))
      .to.emit(coin, "DonationRecorded")
      .withArgs(id(1), hospital.address, donor.address, REWARD);
    expect(await coin.balanceOf(donor.address)).to.equal(REWARD);
    expect(await coin.balanceOf(hospital.address)).to.equal(90n);

    await expect(coin.connect(donor).redeem(store.address, 6n))
      .to.emit(coin, "Redeemed")
      .withArgs(donor.address, store.address, 6n);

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
        () => c.setDonationReward(1n),
        () => c.setMinDonationInterval(1n),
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
        coin.connect(hospital).recordDonation(id(1), donor.address),
      ).to.be.revertedWithCustomError(coin, "WrongRole");
    });

    it("opens a claim for coins held by a removed store", async function () {
      const { coin, store, donor } = await loadDonated();
      await coin.connect(donor).redeem(store.address, REWARD);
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
      await coin.connect(donor).redeem(store.address, 5n);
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
          coin.connect(account).recordDonation(id(1), donor.address),
        ).to.be.revertedWithCustomError(coin, "WrongRole");
      }
    });

    it("rejects a reused donation ID, even from another hospital", async function () {
      const { coin, hospital2, donor2 } = await loadDonated();
      await expect(
        coin.connect(hospital2).recordDonation(id(1), donor2.address),
      ).to.be.revertedWithCustomError(coin, "DonationAlreadyRecorded");
    });

    it("enforces the waiting period across all hospitals", async function () {
      const { coin, hospital2, donor } = await loadDonated();
      const allowedAt = (await coin.lastDonationAt(donor.address)) + INTERVAL;

      await networkHelpers.time.setNextBlockTimestamp(allowedAt - 1n);
      await expect(coin.connect(hospital2).recordDonation(id(2), donor.address))
        .to.be.revertedWithCustomError(coin, "DonatedTooRecently")
        .withArgs(allowedAt);

      await networkHelpers.time.increaseTo(allowedAt);
      await coin.connect(hospital2).recordDonation(id(2), donor.address);
      expect(await coin.balanceOf(donor.address)).to.equal(REWARD * 2n);
    });

    it("cannot reward the ministry, hospitals or stores", async function () {
      const { coin, ministry, hospital, hospital2, store } = await load();
      for (const account of [ministry, hospital, hospital2, store]) {
        await expect(
          coin.connect(hospital).recordDonation(id(1), account.address),
        ).to.be.revertedWithCustomError(coin, "AccountNotEligible");
      }
    });

    it("fails without recording anything when the hospital is out of coins", async function () {
      const { coin, hospital, donor } = await load();
      await coin.setDonationReward(101n);
      await expect(
        coin.connect(hospital).recordDonation(id(1), donor.address),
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
        coin.connect(donor).redeem(donor2.address, 1n),
      ).to.be.revertedWithCustomError(coin, "WrongRole");
      await expect(
        coin.connect(donor).redeem(store.address, REWARD + 1n),
      ).to.be.revertedWithCustomError(coin, "ERC20InsufficientBalance");
    });

    it("does not let hospitals spend coins meant for donors", async function () {
      const { coin, hospital, store } = await load();
      await expect(
        coin.connect(hospital).redeem(store.address, 1n),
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
      return { ...ctx, coin: coin.connect(stranger), key, now, prepare, args: [store.address, 4n] };
    }

    it("acts for the wallet that signed, whoever sends it, and only once", async function () {
      const { coin, donor, store, prepare, args } = await pass();
      const call = await prepare("redeem", args);
      await expect(coin.execute(...call))
        .to.emit(coin, "Redeemed")
        .withArgs(donor.address, store.address, 4n);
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
        ...(await prepare("recordDonation", [id(5), donor2.address], { signer: hospital })),
      );
      expect((await coin.donations(id(5))).hospital).to.equal(hospital.address);
    });

    it("gives no more rights than the wallet has, and passes on the reason", async function () {
      const { coin, hospital, store, donor, prepare } = await pass();
      const mint = await prepare("mintToHospital", [hospital.address, 1n]);
      await expect(coin.execute(...mint))
        .to.be.revertedWithCustomError(coin, "OwnableUnauthorizedAccount")
        .withArgs(donor.address);
      const tooMuch = await prepare("redeem", [store.address, 11n]);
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
      ] as const) {
        await expect(
          coin.execute(...(await prepare(method, [...args], { signer: ministry }))),
        ).to.be.revertedWithCustomError(coin, "DirectCallRequired");
      }
    });
  });

  it("rejects zero values", async function () {
    const { coin, hospital, store, donor } = await loadDonated();
    const calls = [
      () => coin.mintToHospital(hospital.address, 0n),
      () => coin.setDonationReward(0n),
      () => coin.setMinDonationInterval(0n),
      () => coin.connect(hospital).recordDonation(ethers.ZeroHash, donor.address),
      () => coin.connect(donor).redeem(store.address, 0n),
      () => coin.connect(store).claimReimbursement(0n),
    ];
    for (const call of calls) {
      await expect(call()).to.be.revertedWithCustomError(coin, "ZeroValue");
    }
  });
});
