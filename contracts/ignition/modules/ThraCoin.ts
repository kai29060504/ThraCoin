import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("ThraCoinModule", (m) => {
  // The deploying wallet becomes the ministry.
  const ministry = m.getAccount(0);
  const reward = m.getParameter("reward", 10n);
  // 3 months, the minimum for every donor. The app applies the 4-month wait for women.
  const interval = m.getParameter("minDonationInterval", 90n * 24n * 60n * 60n);

  // Version 2 lets people confirm actions in the app. The new ID deploys it beside version 1.
  const thraCoin = m.contract("ThraCoin", [ministry, reward, interval], { id: "ThraCoinV2" });

  return { thraCoin };
});
