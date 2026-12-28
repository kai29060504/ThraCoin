import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("ThraCoinModule", (m) => {
  // The deploying wallet becomes the ministry.
  const ministry = m.getAccount(0);
  const reward = m.getParameter("reward", 10n);
  // 3 months, the minimum for every donor. The app applies the 4-month wait for women.
  const interval = m.getParameter("minDonationInterval", 90n * 24n * 60n * 60n);

  // The app's public approver address. `npm run setup:sepolia` in web/ makes the key for it.
  const approver = m.getParameter<string>("approver");

  // Version 4: stores can refund donors, and the ministry can refuse a claim. The new ID deploys it
  // beside the older versions.
  const thraCoin = m.contract("ThraCoinV4", [ministry, approver, reward, interval], {
    id: "ThraCoinV4",
  });

  return { thraCoin };
});
