// The website's words in Dzongkha: English on the left, Dzongkha on the right.
//
// NOT YET CHECKED BY A FLUENT SPEAKER. Correct the right side only. The left side must stay the
// same as on the website. A text that is not in this list is shown in English.
//
// {1}, {2} and so on stand for a name, a number or a date. Keep each of them on the right side too,
// in the place where it belongs in the sentence. Write numbers as 0 to 9: the website shows them as ༠ to ༩.
//
// The second list, DZONGKHA_SAFETY, has consent, health and emergency texts. A wrong word there
// could harm someone, so the website also shows the English below them. Check these first.
export const DZONGKHA: Record<string, string> = {
  // Menu and buttons
  "How it works": "ལཱ་ག་དེ་སྦེ་འབདཝ་ཨིན་ན།",
  "Who it’s for": "ག་གི་དོན་ལུ་ཨིན་ན།",
  "Questions": "དྲི་བ།",
  "Contact us": "ང་བཅས་ལུ་འབྲེལ་བ་འཐབ།",
  "Menu": "དཀར་ཆག",
  "My page": "ངེའི་ཤོག་ལེབ།",
  "Sign out": "ཕྱིར་འཐོན།",
  "Connect wallet": "དངུལ་ཁུག་མཐུད།",
  "Check your wallet…": "ཁྱོད་རའི་དངུལ་ཁུག་བལྟ།…",
  "Donate now": "ད་ལྟོ་ཁྲག་བྱིན།",
  "Donors": "ཁྲག་བྱིན་མི།",
  "About us": "ང་བཅས་ཀྱི་སྐོར་ལས།",
  "Who can I help?": "ང་གིས་ག་ལུ་ཕན་ཐོགས་ཚུགས།",

  // Home page
  "Help someone get the blood they need": "ཁྲག་དགོ་མི་ལུ་གྲོགས་རམ་འབད།",
  "ThraCoin connects blood donors with hospitals, and thanks every donor with coins for medical supplies.":
    "ThraCoin གིས་ ཁྲག་བྱིན་མི་དང་སྨན་ཁང་ མཐུད་དོ་ཡོདཔ་ཨིན། ཁྲག་བྱིན་མི་ག་ར་ལུ་ སྨན་ཆས་ཀྱི་དོན་ལུ་ ThraCoin བྱིནམ་ཨིན།",
  "Offer to donate": "ཁྲག་བྱིན་ནི་ཨིན་ཟེར་བཀོད།",
  "Give blood": "ཁྲག་བྱིན།",
  "Receive ThraCoin": "ThraCoin ཐོབ།",
  "Use your coins": "ThraCoin ལག་ལེན་འཐབ།",
  "Register once and choose a hospital. Its staff will contact you.":
    "ཐེངས་གཅིག་ཐོ་བཀོད་འབད་ཞིནམ་ལས་ སྨན་ཁང་གདམ། སྨན་ཁང་གིས་ ཁྱོད་ལུ་འབྲེལ་བ་འཐབ་འོང་།",
  "Visit a medical store and pay for supplies with your coins.":
    "སྨན་ཚོང་ཁང་ནང་སོང་སྟེ་ ThraCoin གིས་ ཅ་ལ་ཉོ།",
  "Who can your blood help?": "ཁྱོད་ཀྱི་ཁྲག་གིས་ ག་ལུ་ཕན་ཐོགས་ཚུགས།",
  "One place for everyone who helps": "གྲོགས་རམ་འབད་མི་ག་ར་གི་དོན་ལུ་ ས་གོ་གཅིག",
  "Hospitals": "སྨན་ཁང་།",
  "Medical stores": "སྨན་ཚོང་ཁང་།",
  "The ministry": "ལྷན་ཁག",
  "Contact the ministry": "ལྷན་ཁག་ལུ་འབྲེལ་བ་འཐབ།",
  "Safe for donors and patients": "ཁྲག་བྱིན་མི་དང་ནདཔ་ལུ་ ཉེན་སྲུང་།",
  "Does it cost anything?": "ཟད་འགྲོ་འགྱོ་ནི་ཨིན་ན།",
  "What do I need to register?": "ཐོ་བཀོད་འབད་ནི་ལུ་ ག་ཅི་དགོཔ་སྨོ།",
  "What can I do with ThraCoin?": "ThraCoin གིས་ ག་ཅི་འབད་ཚུགས།",
  "Who can see my details?": "ངེའི་རྒྱས་བཤད་ ག་གིས་མཐོང་ཚུགས།",
  "Ready to help?": "གྲོགས་རམ་འབད་ནི་ལུ་ གྲ་སྒྲིག་ཡོད་ག",
  "Donations recorded": "ཐོ་བཀོད་འབད་ཡོད་པའི་ཁྲག་བྱིན།",

  // Register and contact
  "Donate blood": "ཁྲག་བྱིན།",
  "What happens next": "ཤུལ་ལས་ ག་ཅི་འབད་ནི།",
  "First, connect your wallet": "དང་པ་ར་ ཁྱོད་རའི་དངུལ་ཁུག་མཐུད།",
  "Your details": "ཁྱོད་ཀྱི་རྒྱས་བཤད།",
  "Full name": "མིང་ཆ་ཚང་།",
  "Name": "མིང་།",
  "Phone number": "བརྒྱུད་འཕྲིན་ཨང་།",
  "City": "ཁྲོམ་སྡེ།",
  "Email": "གློག་འཕྲིན།",
  "Sex": "ཕོ་མོ།",
  "Male": "ཕོ།",
  "Female": "མོ།",
  "Hospital": "སྨན་ཁང་།",
  "Send a message": "འཕྲིན་དོན་གཏང་།",
  "Send message": "འཕྲིན་དོན་གཏང་།",
  "Message": "འཕྲིན་དོན།",
  "Hospitals and medical stores": "སྨན་ཁང་དང་ སྨན་ཚོང་ཁང་།",

  // The donor's page
  "Your ThraCoin": "ཁྱོད་ཀྱི་ ThraCoin",
  "Your shop code": "ཁྱོད་ཀྱི་ཚོང་ཁང་ཨང་རྟགས།",
  "Show it at a store to pay with your coins.": "ThraCoin གིས་ ཅ་ལ་ཉོ་ནི་ལུ་ འདི་ཚོང་ཁང་ནང་སྟོན།",
  "Medical items": "སྨན་ཆས།",
  "Donate": "ཁྲག་བྱིན།",
  "Purchases": "ཉོ་ཡོད་པའི་ཅ་ལ།",
  "My details": "ངེའི་རྒྱས་བཤད།",
  "What you can get with ThraCoin": "ThraCoin གིས་ ག་ཅི་ཉོ་ཚུགས།",
  "Your donations": "ཁྱོད་ཀྱི་ཁྲག་བྱིན།",
  "Your purchases": "ཁྱོད་ཀྱིས་ཉོ་ཡོད་པའི་ཅ་ལ།",
  "Change hospital": "སྨན་ཁང་བསྒྱུར།",
  "Book a time": "དུས་ཚོད་བཟུང་།",
  "Book visit": "དུས་ཚོད་བཟུང་།",
  "Change the time": "དུས་ཚོད་བསྒྱུར།",
  "Change visit": "དུས་ཚོད་བསྒྱུར།",
  "Cancel visit": "དུས་ཚོད་ཆ་མེད་གཏང་།",
  "Day": "ཉིནམ།",
  "Time": "ཆུ་ཚོད།",
  "Date": "ཚེས་གྲངས།",
  "Order": "ཨང་།",
  "Item": "ཅ་ལ།",
  "Store": "ཚོང་ཁང་།",
  "Total": "བསྡོམས།",
  "Status": "གནས་རིམ།",
  "Pay now": "ད་ལྟོ་སྤྲོད།",
  "Cancel": "ཆ་མེད་གཏང་།",
  "Received": "ཐོབ་ཡི།",
  "Paid": "སྤྲོད་ཡི།",
  "Not paid": "མ་སྤྲོད།",
  "Refunded": "ལོག་སྤྲོད་ཡི།",
  "Edit my details": "ངེའི་རྒྱས་བཤད་བསྒྱུར།",
  "Save": "སྲུངས།",

  // Everywhere
  "Demo for testing. Please do not enter real personal details.":
    "འདི་ བརྟག་དཔྱད་ཀྱི་དོན་ལུ་རྐྱངམ་ཅིག་ཨིན། ཁྱོད་རའི་རྒྱས་བཤད་ངོ་མ་ མ་བཙུགས།",
  "Connects blood donors and hospitals, and thanks every donor for giving.":
    "ཁྲག་བྱིན་མི་དང་སྨན་ཁང་ མཐུད་དོ་ཡོདཔ་ཨིན། ཁྲག་བྱིན་མི་ག་ར་ལུ་ བཀའ་དྲིན་ཆེ།",
  "Loading…": "མངོན་གསལ་འབད་དོ།…",
  "Choose…": "གདམ།…",
  "Actions": "བྱ་བ།",
  "Pages": "ཤོག་ལེབ།",
  "Page {1}": "ཤོག་ལེབ་ {1}",
  "{1}–{2} of {3}": "{3} ལས་ {1}–{2}",
  "Previous": "ཧེ་མམ།",
  "Next": "ཤུལ་མམ།",
  "All": "ག་ར།",
  "Search items": "ཅ་ལ་འཚོལ།",
  "Nothing matches.": "ཅ་ལ་ག་ནི་ཡང་ མ་ཐོབ།",
  "Copy": "འདྲ་བཤུས་རྐྱབ།",
  "Copied": "འདྲ་བཤུས་རྐྱབ་ཡི།",
  "Copy your shop code": "ཁྱོད་ཀྱི་ཚོང་ཁང་ཨང་རྟགས་ འདྲ་བཤུས་རྐྱབ།",
  "yes": "ཨིན།",
  "no": "མེན།",
  "Sunday": "གཟའ་ཟླ་བ།",
  "Monday": "གཟའ་མིག་དམར།",
  "Tuesday": "གཟའ་ལྷག་པ།",
  "Wednesday": "གཟའ་ཕུར་བུ།",
  "Thursday": "གཟའ་པ་སངས།",
  "Friday": "གཟའ་སྤེན་པ།",
  "Saturday": "གཟའ་ཉི་མ།",
  "This page could not load": "ཤོག་ལེབ་འདི་ མངོན་གསལ་འབད་མ་ཚུགས།",
  "Try again": "ལོག་འབད།",
  "{1} did not answer. Check your internet connection, then try again.":
    "{1} གིས་ ལན་མ་བྱིན། ཁྱོད་ཀྱི་ཨིན་ཊར་ནེཊ་བལྟ་ཞིནམ་ལས་ ལོག་འབད།",

  // The confirmation box and messages
  "Please confirm": "ངེས་གཏན་བཟོ་གནང་།",
  "Confirm": "ངེས་གཏན་བཟོ།",
  "Reject": "ངོས་ལེན་མི་འབད།",
  "Details": "རྒྱས་བཤད།",
  "For": "དོན་ལུ།",
  "Your wallet": "ཁྱོད་ཀྱི་དངུལ་ཁུག",
  "Saved on": "སྲུང་ས།",
  "Network fee": "ཡོངས་འབྲེལ་གླ།",
  "Free for you": "ཁྱོད་ལུ་ རིན་མེད།",
  "Saving on {1}…": "{1} ནང་སྲུང་དོ།…",
  "Please keep this page open.": "ཤོག་ལེབ་འདི་ ཁ་ཕྱེ་སྟེ་རང་བཞག་གནང་།",
  "See it on the blockchain": "blockchain ནང་བལྟ།",
  "Close message": "འཕྲིན་དོན་ཁ་བསྡམས།",
  "Blockchain step not done:": "blockchain གི་གོམ་པ་ མ་འགྲུབ།",
  "You rejected this. Nothing was sent.": "ཁྱོད་ཀྱིས་ ངོས་ལེན་མ་འབད། ག་ནི་ཡང་མ་གཏང་།",
  "Could not reach the server. Check the page before trying again.":
    "སར་བར་དང་འབྲེལ་བ་འཐབ་མ་ཚུགས། ལོག་མ་འབད་བའི་ཧེ་མ་ ཤོག་ལེབ་བལྟ།",
  "Something went wrong. Is the blockchain running?":
    "འཛོལ་བ་ཅིག་བྱུང་ཡི། blockchain ལཱ་འབད་བའི་བསྒང་ཨིན་ན།",
  "The blockchain could not be reached.": "blockchain དང་འབྲེལ་བ་འཐབ་མ་ཚུགས།",
  "The blockchain rejected this.": "blockchain གིས་ འདི་ངོས་ལེན་མ་འབད།",
  "This was already done.": "འདི་ ཧེ་མ་ལས་འབད་ཚར་ཡི།",
  "This confirmation is no longer valid. Please try again.":
    "ངེས་གཏན་འདི་ ད་ལས་ཕར་ཆ་གནས་མེད། ལོག་འབད་གནང་།",
  "The app's approval is no longer valid. Please try again.":
    "གནང་བ་འདི་ ད་ལས་ཕར་ཆ་གནས་མེད། ལོག་འབད་གནང་།",
  "The app’s fee wallet has no ETH left. The ministry must refill it.":
    "གླ་སྤྲོད་ནི་གི་དངུལ་ཁུག་ནང་ ETH མིན་འདུག ལྷན་ཁག་གིས་ ལོག་བཙུགས་དགོ",
  "{1} is required.": "{1} བཙུགས་དགོ",
  "{1} is too long.": "{1} རིངམ་དྲགས་པས།",
  "Enter a valid email address.": "གློག་འཕྲིན་ཁ་བྱང་ ངེས་བདེན་བཙུགས།",
  "Enter a valid phone number.": "བརྒྱུད་འཕྲིན་ཨང་ ངེས་བདེན་བཙུགས།",
  "Saved.": "སྲུང་ཡི།",

  // Signing in
  "No wallet found. Install the MetaMask extension first.":
    "དངུལ་ཁུག་མ་ཐོབ། དང་པ་ར་ MetaMask གཞི་བཙུགས་འབད།",
  "Opening the MetaMask app. Connect your wallet there. If it does not open, install the app first.":
    "MetaMask གློག་རིམ་ཁ་ཕྱེ་དོ། དེ་ནང་ལས་ དངུལ་ཁུག་མཐུད། ཁ་མ་ཕྱེ་བ་ཅིན་ དང་པ་ར་ གློག་རིམ་གཞི་བཙུགས་འབད།",
  "You cancelled in your wallet.": "ཁྱོད་ཀྱིས་ དངུལ་ཁུག་ནང་ ཆ་མེད་བཏང་ཡི།",
  "Your wallet is already waiting for you. Open it to continue.":
    "ཁྱོད་ཀྱི་དངུལ་ཁུག་གིས་ སྒུག་སྟེ་ཡོད། འཕྲོ་མཐུད་ནི་ལུ་ ཁ་ཕྱེ།",
  "The wallet reported an error. Check that it is unlocked.":
    "དངུལ་ཁུག་ནང་ འཛོལ་བ་འདུག ལྡེ་མིག་ཕྱེ་ཡོད་ག་ བལྟ།",
  "Choose an account in your wallet.": "ཁྱོད་ཀྱི་དངུལ་ཁུག་ནང་ རྩིས་ཁྲ་གདམ།",
  "Could not connect. Try again.": "མཐུད་མ་ཚུགས། ལོག་འབད།",
  "Sign-in expired. Please connect again.": "ནང་འཛུལ་གྱི་དུས་ཚོད་རྫོགས་ཡི། ལོག་མཐུད་གནང་།",
  "The signature does not match this wallet.": "མིང་རྟགས་འདི་ དངུལ་ཁུག་དང་མ་མཐུན།",
  "Your sign-in has ended. Sign out, then connect your wallet again.":
    "ཁྱོད་ཀྱི་ནང་འཛུལ་རྫོགས་ཡི། ཕྱིར་འཐོན་འབད་ཞིནམ་ལས་ དངུལ་ཁུག་ལོག་མཐུད།",
  "Your sign-in has expired. Sign out, then connect your wallet again.":
    "ཁྱོད་ཀྱི་ནང་འཛུལ་གྱི་དུས་ཚོད་རྫོགས་ཡི། ཕྱིར་འཐོན་འབད་ཞིནམ་ལས་ དངུལ་ཁུག་ལོག་མཐུད།",
  "Your sign-in does not match. Sign out, then connect your wallet again.":
    "ཁྱོད་ཀྱི་ནང་འཛུལ་མ་མཐུན། ཕྱིར་འཐོན་འབད་ཞིནམ་ལས་ དངུལ་ཁུག་ལོག་མཐུད།",
  "Connect the right wallet to do this.": "འདི་འབད་ནི་ལུ་ དངུལ་ཁུག་ངེས་བདེན་མཐུད།",
  "Connect your wallet again to do this.": "འདི་འབད་ནི་ལུ་ དངུལ་ཁུག་ལོག་མཐུད།",
  "This wallet already has another role.": "དངུལ་ཁུག་འདི་ལུ་ འགན་ཁུར་གཞན་ཡོད།",
  "This wallet already has another role or holds coins.":
    "དངུལ་ཁུག་འདི་ལུ་ འགན་ཁུར་གཞན་ ཡང་ན་ ThraCoin ཡོད།",
  "This wallet is not registered on the blockchain for that.":
    "དངུལ་ཁུག་འདི་ དེའི་དོན་ལུ་ blockchain ནང་ ཐོ་བཀོད་འབད་མ་ཡོད།",
  "This wallet belongs to a hospital or store.": "དངུལ་ཁུག་འདི་ སྨན་ཁང་ ཡང་ན་ ཚོང་ཁང་གི་ཨིན།",
  "This wallet is already registered.": "དངུལ་ཁུག་འདི་ ཐོ་བཀོད་འབད་ཚར་ཡི།",

  // Home page, longer texts
  "The hospital checks that you can donate safely and records your donation.":
    "ཁྱོད་ཀྱིས་ ཉེན་ཁ་མེད་པར་ཁྲག་བྱིན་ཚུགས་ག་ སྨན་ཁང་གིས་བརྟག་དཔྱད་འབད་དེ་ ཐོ་བཀོད་འབདཝ་ཨིན།",
  "Confirm the donation on your page. Every donation earns the same thank-you.":
    "ཁྲག་བྱིན་ཡོདཔ་ ཁྱོད་རའི་ཤོག་ལེབ་ནང་ངེས་གཏན་བཟོ། ཁྲག་བྱིན་ཐེངས་རེ་ལུ་ ThraCoin གཅིག་མཚུངས་ཐོབ།",
  "Donors register themselves. The ministry adds hospitals and medical stores, who then connect their wallet to open their page.":
    "ཁྲག་བྱིན་མི་གིས་ རང་གིས་ཐོ་བཀོད་འབདཝ་ཨིན། སྨན་ཁང་དང་སྨན་ཚོང་ཁང་ཚུ་ ལྷན་ཁག་གིས་བཙུགས་ཞིནམ་ལས་ ཁོང་གིས་ དངུལ་ཁུག་མཐུད་དེ་ ཁོང་རའི་ཤོག་ལེབ་ཁ་ཕྱེཝ་ཨིན།",
  "See usable blood by group and expiry date": "ལག་ལེན་འཐབ་བཏུབ་པའི་ཁྲག་ སྡེ་ཚན་དང་དུས་ཡོལ་ཚེས་གྲངས་ཀྱི་ཐོག་ལས་བལྟ།",
  "Search other hospitals and alert matching donors": "སྨན་ཁང་གཞན་ནང་འཚོལ་ཏེ་ འོས་འབབ་ཡོད་པའི་ཁྲག་བྱིན་མི་ལུ་ བརྡ་གཏང་།",
  "Send bags to a hospital that needs them": "ཁྲག་དགོ་པའི་སྨན་ཁང་ལུ་ ཁྲག་ཁུག་གཏང་།",
  "Show your items and stock to donors": "ཁྱོད་ཀྱི་ཅ་ལ་དང་མཛོད་ཚུ་ ཁྲག་བྱིན་མི་ལུ་སྟོན།",
  "Accept ThraCoin with the donor’s shop code": "ཁྲག་བྱིན་མི་གི་ཚོང་ཁང་ཨང་རྟགས་ཐོག་ལས་ ThraCoin ལེན།",
  "Claim your money with a PDF of every sale": "བཙོང་བཙོངམ་ག་ར་གི་ PDF ཐོག་ལས་ ཁྱོད་ཀྱི་དངུལ་ཞུ།",
  "See which blood groups run low, and where": "ཁྲག་གི་སྡེ་ཚན་ག་ཅི་ ག་ཏེ་ཉུང་སུ་སོང་ཡོདཔ་བལྟ།",
  "Ask donors for help before stock runs out": "ཁྲག་མ་རྫོགས་པའི་ཧེ་མ་ ཁྲག་བྱིན་མི་ལུ་ གྲོགས་རམ་ཞུ།",
  "Check every store claim before paying it": "དངུལ་མ་སྤྲོད་པའི་ཧེ་མ་ ཚོང་ཁང་གི་ཞུ་བ་ག་ར་བརྟག་དཔྱད་འབད།",
  "Want to join as a hospital or store?": "སྨན་ཁང་ ཡང་ན་ ཚོང་ཁང་སྦེ་ བཅའ་མར་གཏོགས་ནི་ཨིན་ན།",
  "Donors are checked first": "དང་པ་ར་ ཁྲག་བྱིན་མི་བརྟག་དཔྱད་འབདཝ་ཨིན།",
  "Hospital staff check a donor’s ID card and health before every donation.":
    "ཁྲག་མ་བྱིན་པའི་ཧེ་མ་ཨ་རྟག་ར་ སྨན་ཁང་གི་ལས་བྱེདཔ་གིས་ ཁྲག་བྱིན་མི་གི་ངོ་སྤྲོད་ལག་ཁྱེར་དང་གཟུགས་ཁམས་ བརྟག་དཔྱད་འབདཝ་ཨིན།",
  "Blood is tested": "ཁྲག་བརྟག་དཔྱད་འབདཝ་ཨིན།",
  "A bag joins the stock only after the hospital records that it passed its lab tests.":
    "ཁྲག་ཁུག་འདི་ བརྟག་དཔྱད་ཁང་གི་བརྟག་དཔྱད་མཐར་འཁྱོལ་བའི་ཐོ་ སྨན་ཁང་གིས་བཀོད་པའི་ཤུལ་ལས་རྐྱངམ་ཅིག་ མཛོད་ནང་བཙུགསཔ་ཨིན།",
  "Donors confirm": "ཁྲག་བྱིན་མི་གིས་ ངེས་གཏན་བཟོཝ་ཨིན།",
  "Coins are given only when the donor confirms that they really donated.":
    "ཁྲག་བྱིན་མི་གིས་ ཁྲག་ངོ་མ་བྱིན་ཡི་ཟེར་ ངེས་གཏན་བཟོ་བའི་སྐབས་རྐྱངམ་ཅིག་ ThraCoin བྱིནམ་ཨིན།",
  "Details stay private": "རྒྱས་བཤད་ཚུ་ གསང་བ་སྦེ་བཞགཔ་ཨིན།",
  "Names, blood groups and patient records are never put on the blockchain.":
    "མིང་དང་ ཁྲག་གི་སྡེ་ཚན་ ནདཔ་གི་ཐོ་ཚུ་ blockchain ནང་ ནམ་ཡང་མི་བཙུགས།",
  "The MetaMask wallet, in a computer browser or as an app on your phone, and your phone number. The wallet is where you receive your coins. Bring your ID card to the hospital.":
    "གློག་རིག་བརྡ་འཚོལ་ཆས་ ཡང་ན་ འགྲུལ་འཕྲིན་ནང་ MetaMask དངུལ་ཁུག་དང་ ཁྱོད་ཀྱི་བརྒྱུད་འཕྲིན་ཨང་དགོ ཁྱོད་ལུ་ ThraCoin དངུལ་ཁུག་དེ་ནང་ཐོབ་འོང་། སྨན་ཁང་ལུ་ ངོ་སྤྲོད་ལག་ཁྱེར་འབག་ཤོག",
  "No. Registering, donating and confirming are free for you. The app pays the network fees.":
    "མེན། ཐོ་བཀོད་འབད་ནི་དང་ ཁྲག་བྱིན་ནི་ ངེས་གཏན་བཟོ་ནི་ཚུ་ ཁྱོད་ལུ་རིན་མེད་ཨིན། ཡོངས་འབྲེལ་གླ་ཚུ་ ཡོངས་འབྲེལ་ས་ཁོངས་འདི་གིས་སྤྲོདཔ་ཨིན།",
  "Pay for medical supplies at the stores on ThraCoin. Coins can’t be sold or sent to other people.":
    "ThraCoin ནང་ཡོད་པའི་ཚོང་ཁང་ཚུ་ནང་ལས་ སྨན་ཆས་ཉོ་ཚུགས། ThraCoin འདི་ མི་གཞན་ལུ་ བཙོང་ནི་དང་གཏང་ནི་མི་ཚུགས།",
  "The hospital you choose sees your name, blood group, city and phone number. Patients never see who donated, and donors never see who was helped.":
    "ཁྱོད་ཀྱིས་གདམ་པའི་སྨན་ཁང་གིས་ ཁྱོད་ཀྱི་མིང་དང་ ཁྲག་གི་སྡེ་ཚན་ ཁྲོམ་སྡེ་ བརྒྱུད་འཕྲིན་ཨང་ཚུ་མཐོངམ་ཨིན། ནདཔ་གིས་ ཁྲག་ག་གིས་བྱིན་ཡི་ག་མི་མཐོང་། ཁྲག་བྱིན་མི་གིས་ཡང་ ག་ལུ་ཕན་ཐོགས་ཡི་ག་མི་མཐོང་།",
  "What if I lose my wallet?": "ངེའི་དངུལ་ཁུག་བྱང་སོང་པ་ཅིན་ ག་ཅི་འབད་ནི།",
  "Contact the ministry with your ID card. If a hospital has recorded your card, your coins and donation history can be moved to a new wallet.":
    "ངོ་སྤྲོད་ལག་ཁྱེར་འབག་སྟེ་ ལྷན་ཁག་ལུ་འབྲེལ་བ་འཐབ། སྨན་ཁང་གིས་ ཁྱོད་ཀྱི་ལག་ཁྱེར་ཐོ་བཀོད་འབད་ཡོད་པ་ཅིན་ ཁྱོད་ཀྱི་ ThraCoin དང་ ཁྲག་བྱིན་པའི་ལོ་རྒྱུས་ཚུ་ དངུལ་ཁུག་གསརཔ་ནང་སྤོ་ཚུགས།",
  "Something else?": "གཞན་ག་ཅི་ར་ཨིན་རུང་།",
  "Families often struggle to find blood when they need it most. ThraCoin is a hackathon project that lets hospitals keep track of their blood, helps donors come forward, and gives the ministry a clear view of where stock is running low.":
    "ཁྲག་ཁག་ཆེ་ཤོས་སྦེ་དགོ་པའི་སྐབས་ བཟའ་ཚང་ཚུ་གིས་ ཁྲག་འཚོལ་ནི་ལུ་ དཀའ་ངལ་འཕྲདཔ་ཨིན། ThraCoin འདི་ hackathon གི་ལས་འགུལ་ཅིག་ཨིན། འདི་གིས་ སྨན་ཁང་ལུ་ ཁྲག་གི་ཐོ་བཞག་ནི་དང་ ཁྲག་བྱིན་མི་ལུ་ གདོང་ཁར་འཐོན་ནི་ལུ་གྲོགས་རམ་འབདཝ་མ་ཚད་ ཁྲག་ག་ཏེ་ཉུང་སུ་སོང་ཡོདཔ་ ལྷན་ཁག་ལུ་སྟོནམ་ཨིན།",
  "Coin rewards are recorded on a blockchain so that they can be checked. Only wallet addresses, amounts and random numbers go there.":
    "ThraCoin བྱིན་ཡོདཔ་ཚུ་ བརྟག་དཔྱད་འབད་ཚུགསཔ་སྦེ་ blockchain ནང་ཐོ་བཀོད་འབདཝ་ཨིན། དེ་ནང་ དངུལ་ཁུག་གི་ཁ་བྱང་དང་ གྱངས་ཁ་ གང་བྱུང་ཨང་ཚུ་རྐྱངམ་ཅིག་འགྱོཝ་ཨིན།",
  "My blood group is": "ངེའི་ཁྲག་གི་སྡེ་ཚན་འདི་",

  // Health answers without English, at the owner's request. Check these first too.
  "Can I donate?": "ང་གིས་ ཁྲག་བྱིན་ཚུགས་ག",
  "You must be 18 or older. Before every donation, hospital staff check your weight, blood pressure and health history, and tell you if you should wait.":
    "ཁྱོད་ སྐྱེས་ལོ་ 18 ཡང་ན་ དེ་ལས་ལྷག་དགོ ཁྲག་མ་བྱིན་པའི་ཧེ་མ་ཨ་རྟག་ར་ སྨན་ཁང་གི་ལས་བྱེདཔ་གིས་ ཁྱོད་ཀྱི་ལྗིད་ཚད་དང་ ཁྲག་ཤེད་ གཟུགས་ཁམས་ཀྱི་ལོ་རྒྱུས་ བརྟག་དཔྱད་འབད་དེ་ ཁྱོད་སྒུག་དགོཔ་ཨིན་པ་ཅིན་ སླབ་འོང་།",
  "How often can I donate?": "ང་གིས་ ཁྲག་ཐེངས་ག་དེམ་ཅིག་ བྱིན་ཚུགས།",
  "Men can donate again after {1} days and women after {2} days. Your page counts the days for you.":
    "ཕོ་སྐྱེས་ཀྱིས་ ཉིནམ་ {1} གི་ཤུལ་ལས་དང་ ཨམ་སྲུ་གིས་ ཉིནམ་ {2} གི་ཤུལ་ལས་ ལོག་བྱིན་ཚུགས། ཁྱོད་རའི་ཤོག་ལེབ་ཀྱིས་ ཉིནམ་གྱངས་ཁ་རྐྱབ་འོང་།",

  // Register and contact, longer texts
  "One donation can help more than one person.": "ཁྲག་ཐེངས་གཅིག་བྱིན་མི་གིས་ མི་གཅིག་ལས་ལྷག་སྟེ་ལུ་ཕན་ཐོགས་ཚུགས།",
  "Connect your wallet and fill in your details.": "དངུལ་ཁུག་མཐུད་དེ་ ཁྱོད་རའི་རྒྱས་བཤད་བཙུགས།",
  "The hospital you choose calls you to agree on a time.": "ཁྱོད་ཀྱིས་གདམ་པའི་སྨན་ཁང་གིས་ དུས་ཚོད་གྲོས་བསྡུར་འབད་ནི་ལུ་ བརྒྱུད་འཕྲིན་གཏང་འོང་།",
  "Confirm the donation on your page to receive your ThraCoin.": "ThraCoin ཐོབ་ནི་ལུ་ ཁྱོད་རའི་ཤོག་ལེབ་ནང་ ཁྲག་བྱིན་ཡོདཔ་ངེས་གཏན་བཟོ།",
  "Your wallet is where you receive ThraCoin. Connecting is free, and you do it once: after that, you confirm everything here on the website.":
    "ཁྱོད་ལུ་ ThraCoin དངུལ་ཁུག་ནང་ཐོབ་འོང་། མཐུད་ནི་ལུ་རིན་མེད། ཐེངས་གཅིག་མཐུད་དེ་ དེའི་ཤུལ་ལས་ ག་ར་ཡོངས་འབྲེལ་ས་ཁོངས་འདི་ནང་ ངེས་གཏན་བཟོཝ་ཨིན།",
  "No wallet yet?": "ད་ལྟོ་དངུལ་ཁུག་མེད་ག",
  "Get MetaMask": "MetaMask ལེན།",
  "It is a free browser extension, or an app on your phone. Then come back and reload this page.":
    "འདི་ བརྡ་འཚོལ་ཆས་ཀྱི་ རིན་མེད་ཁ་སྐོང་ ཡང་ན་ འགྲུལ་འཕྲིན་གྱི་གློག་རིམ་ཅིག་ཨིན། དེའི་ཤུལ་ལས་ ལོག་འོངས་ཏེ་ ཤོག་ལེབ་འདི་སླར་མངོན་འབད།",
  "This wallet belongs to an organization. To donate, connect a personal wallet.":
    "དངུལ་ཁུག་འདི་ ལས་ཚོགས་ཅིག་གི་ཨིན། ཁྲག་བྱིན་ནི་ལུ་ རང་སོའི་དངུལ་ཁུག་མཐུད།",
  "Only the hospital you choose sees them.": "ཁྱོད་ཀྱིས་གདམ་པའི་སྨན་ཁང་གིས་རྐྱངམ་ཅིག་ མཐོངམ་ཨིན།",
  "Email for blood alerts (optional)": "ཁྲག་དགོ་པའི་བརྡ་གི་དོན་ལུ་ གློག་འཕྲིན་ (གདམ་ཁ་ཅན)",
  "Your message goes to the ministry, which runs ThraCoin.": "ཁྱོད་ཀྱི་འཕྲིན་དོན་ ThraCoin འཛིན་སྐྱོང་འཐབ་མི་ ལྷན་ཁག་ལུ་འགྱོཝ་ཨིན།",
  "To join, send your organization’s name, city and wallet address. The ministry checks them and adds you.":
    "བཅའ་མར་གཏོགས་ནི་ལུ་ ཁྱོད་རའི་ལས་ཚོགས་ཀྱི་མིང་དང་ ཁྲོམ་སྡེ་ དངུལ་ཁུག་གི་ཁ་བྱང་གཏང་། ལྷན་ཁག་གིས་ བརྟག་དཔྱད་འབད་དེ་བཙུགས་འོང་།",
  "Thank you. Your message was sent to the ministry.": "བཀའ་དྲིན་ཆེ། ཁྱོད་ཀྱི་འཕྲིན་དོན་ ལྷན་ཁག་ལུ་བཏང་ཡི།",
  "Choose a hospital.": "སྨན་ཁང་གདམ།",
  "Choose a sex.": "ཕོ་མོ་གདམ།",
  "Choose a blood group.": "ཁྲག་གི་སྡེ་ཚན་གདམ།",
  "The hospital can now see your offer.": "ད་ལྟོ་ སྨན་ཁང་གིས་ ཁྱོད་ཀྱི་ཞུ་བ་མཐོང་ཚུགས།",
  "Thank you. The hospital can now contact you.": "བཀའ་དྲིན་ཆེ། ད་ལྟོ་ སྨན་ཁང་གིས་ ཁྱོད་ལུ་འབྲེལ་བ་འཐབ་ཚུགས།",

  // The donor's page, longer texts
  "Hello, {1}": "སྐུ་གཟུགས་བཟང་པོ་ {1}",
  "Blood group {1}": "ཁྲག་གི་སྡེ་ཚན་ {1}",
  "1 donation so far": "ད་ཚུན་ ཁྲག་ཐེངས་ 1 བྱིན་ཡི།",
  "{1} donations so far": "ད་ཚུན་ ཁྲག་ཐེངས་ {1} བྱིན་ཡི།",
  "Ministry of Health": "གསོ་བའི་ལྷན་ཁག",
  "Hospitals that need your help": "ཁྱོད་ཀྱི་གྲོགས་རམ་དགོ་པའི་སྨན་ཁང་།",
  "Within hours": "ཆུ་ཚོད་དག་པ་ཅིག་ནང་།",
  "Today": "ད་རིས།",
  "This week": "ད་རེས་བདུན་ཕྲག་ནང་།",
  "{1} asks you to pay": "{1} གིས་ ཁྱོད་ལུ་སྤྲོད་དགོ་ཟེར་ཞུ་དོ།",
  "To get an item, visit the store that has it.": "ཅ་ལ་ཐོབ་ནི་ལུ་ ཅ་ལ་ཡོད་པའི་ཚོང་ཁང་ནང་སོང་།",
  "If a store can’t give you an item you paid for, it can refund your coins.":
    "ཁྱོད་ཀྱིས་སྤྲོད་ཚར་བའི་ཅ་ལ་ ཚོང་ཁང་གིས་བྱིན་མ་ཚུགས་པ་ཅིན་ ཁྱོད་ཀྱི་ ThraCoin ལོག་སྤྲོད་ཚུགས།",
  "Payments in ThraCoin can’t be refunded in the app.": "ThraCoin གིས་སྤྲོད་མི་ཚུ་ ཡོངས་འབྲེལ་ས་ཁོངས་འདི་ནང་ ལོག་སྤྲོད་མི་ཚུགས།",
  "No store has added items yet.": "ཚོང་ཁང་གིས་ ད་ཚུན་ཅ་ལ་བཙུགས་མ་ཡོད།",
  "Only what I can afford": "ང་གིས་ཉོ་ཚུགས་པའི་ཅ་ལ་རྐྱངམ་ཅིག",
  "Medicine": "སྨན།",
  "Equipment": "མཁོ་ཆས།",
  "Hygiene": "འཕྲོད་བསྟེན།",
  "Other": "གཞན།",
  "Out of stock": "རྫོགས་ཡི།",
  "Low: {1} left": "ཉུང་སུ་: {1} ལྷག་སྟེ་ཡོད།",
  "In stock: {1}": "མཛོད་ནང་: {1}",
  "You need {1} more THRA": "ད་རུང་ THRA {1} དགོ",
  "You offered to donate at {1}. Its staff can see your phone number.":
    "ཁྱོད་ཀྱིས་ {1} ལུ་ ཁྲག་བྱིན་ནི་ཨིན་ཟེར་བཀོད་ཡི། དེའི་ལས་བྱེདཔ་གིས་ ཁྱོད་ཀྱི་བརྒྱུད་འཕྲིན་ཨང་མཐོང་ཚུགས།",
  "Your visit: {1}": "ཁྱོད་ཀྱི་དུས་ཚོད་: {1}",
  "There are no times to book online. The staff will call you.":
    "ཡོངས་འབྲེལ་ཐོག་ལས་ བཟུང་ནིའི་དུས་ཚོད་མིན་འདུག ལས་བྱེདཔ་གིས་ ཁྱོད་ལུ་བརྒྱུད་འཕྲིན་གཏང་འོང་།",
  "Booked for {1} at {2}.": "{1} ཆུ་ཚོད་ {2} ལུ་ བཟུང་ཡི།",
  "Visit cancelled. The hospital can still call you.": "དུས་ཚོད་ཆ་མེད་བཏང་ཡི། སྨན་ཁང་གིས་ ད་རུང་ཁྱོད་ལུ་བརྒྱུད་འཕྲིན་གཏང་ཚུགས།",
  "Offer to donate at a hospital first.": "དང་པ་ར་ སྨན་ཁང་ཅིག་ལུ་ ཁྲག་བྱིན་ནི་ཨིན་ཟེར་བཀོད།",
  "This time is no longer free. Choose another one.": "དུས་ཚོད་འདི་ ད་མི་སྟོང་། གཞན་ཅིག་གདམ།",
  "You have no visit booked.": "ཁྱོད་ཀྱིས་ དུས་ཚོད་བཟུང་མ་ཡོད།",
  "None yet. Your first donation will appear here.": "ད་ཚུན་མེད། ཁྱོད་ཀྱི་ཁྲག་བྱིན་དང་པ་ ནཱ་ལུ་འཐོན་འོང་།",
  "None yet. Visit a store and show your shop code.": "ད་ཚུན་མེད། ཚོང་ཁང་ནང་སོང་སྟེ་ ཁྱོད་ཀྱི་ཚོང་ཁང་ཨང་རྟགས་སྟོན།",
  "Your blood": "ཁྱོད་ཀྱི་ཁྲག",
  "Used to help someone": "མི་ཅིག་ལུ་ཕན་ཐོགས་ནི་ལུ་ ལག་ལེན་འཐབ་ཡི།",
  "Received by the hospital": "སྨན་ཁང་གིས་ཐོབ་ཡི།",
  "Confirm it above": "ལྟག་ལུ་ ངེས་གཏན་བཟོ།",
  "Not sent yet": "ད་ཚུན་གཏང་མ་ཡོད།",
  "Thank you. You received your ThraCoin.": "བཀའ་དྲིན་ཆེ། ཁྱོད་ལུ་ ThraCoin ཐོབ་ཡི།",
  "You already confirmed this donation.": "ཁྱོད་ཀྱིས་ ཁྲག་བྱིན་འདི་ ངེས་གཏན་བཟོ་ཚར་ཡི།",
  "This donation was already confirmed or refused.": "ཁྲག་བྱིན་འདི་ ངེས་གཏན་བཟོ་ཚར་ཡི་ ཡང་ན་ ངོས་ལེན་མ་འབད།",
  "This donation has no reward.": "ཁྲག་བྱིན་འདི་ལུ་ ThraCoin མེད།",
  "This donation is not in your list.": "ཁྲག་བྱིན་འདི་ ཁྱོད་ཀྱི་ཐོ་ནང་མེད།",
  "This alert is closed, has enough donors or no longer matches you.":
    "བརྡ་འདི་ ཁ་བསྡམས་ཡི་ ཡང་ན་ ཁྲག་བྱིན་མི་ལངམ་འདུག་ ཡང་ན་ ཁྱོད་དང་མི་མཐུན།",
  "Paid. The store can now give you your items.": "སྤྲོད་ཡི། ད་ལྟོ་ ཚོང་ཁང་གིས་ ཁྱོད་ལུ་ཅ་ལ་བྱིན་ཚུགས།",
  "This order is already paid.": "འདི་ལུ་ སྤྲོད་ཚར་ཡི།",
  "This order was cancelled.": "འདི་ ཆ་མེད་བཏང་ཡི།",
  "This order can no longer be cancelled.": "འདི་ ད་ལས་ཕར་ ཆ་མེད་གཏང་མི་ཚུགས།",
  "This order does not exist.": "འདི་བཟུམ་ཅིག་མེད།",
  "Order cancelled.": "ཆ་མེད་བཏང་ཡི།",
  "Payment not found yet. Reload this page in a minute before paying again.":
    "སྤྲོད་མི་འདི་ ད་ཚུན་མ་ཐོབ། ལོག་མ་སྤྲོད་པའི་ཧེ་མ་ སྐར་མ་གཅིག་གི་ཤུལ་ལས་ ཤོག་ལེབ་འདི་སླར་མངོན་འབད།",
  "There are not enough coins.": "ThraCoin ལངམ་མིན་འདུག",

  // The donor's list of blockchain actions
  "Blockchain": "ཐོ་བཀོད།",
  "Your blockchain activity": "ཁྱོད་ཀྱི་ blockchain ནང་གི་བྱ་བ།",
  "Everything you confirmed here is saved on {1}. The app sends it for you, so it does not appear in MetaMask’s own activity list.":
    "ཁྱོད་ཀྱིས་ ནཱ་ལུ་ངེས་གཏན་བཟོ་མི་ག་ར་ {1} ནང་ སྲུང་སྟེ་ཡོད། འདི་ ཡོངས་འབྲེལ་ས་ཁོངས་འདི་གིས་ ཁྱོད་ཀྱི་ཚབ་སྦེ་གཏངམ་ལས་ MetaMask གི་ཐོ་ནང་མི་མཐོང་།",
  "Nothing yet.": "ད་ཚུན་མེད།",
  "Confirm your donation": "ཁྱོད་ཀྱི་ཁྲག་བྱིན་ ངེས་གཏན་བཟོ།",
  "You receive the ThraCoin": "ཁྱོད་ལུ་ ThraCoin ཐོབ།",
  "Refuse a donation": "ཁྲག་བྱིན་ ངོས་ལེན་མི་འབད།",
  "The hospital gets the ThraCoin back": "སྨན་ཁང་ལུ་ ThraCoin ལོག་ཐོབ།",
  "Pay a medical store": "སྨན་ཚོང་ཁང་ལུ་སྤྲོད།",
  "{1} THRA to {2}": "{2} ལུ་ THRA {1}",
};

/** Consent, health and emergency texts. The website shows the English below each of them. */
export const DZONGKHA_SAFETY: Record<string, string> = {
  "The Dzongkha text has not been checked by a fluent speaker yet. Where the English is shown too, the English counts.":
    "རྫོང་ཁ་འདི་ རྫོང་ཁ་ལེགས་ཤོམ་ཤེས་མི་ཅིག་གིས་ ད་ཚུན་བརྟག་དཔྱད་འབད་མ་ཡོད། ཨིང་སྐད་ཡང་ཡོད་མི་ནང་ ཨིང་སྐད་འདི་ ངེས་བདེན་སྦེ་བརྩིས།",
  "Not for emergencies. If someone needs blood urgently, call a hospital.":
    "འདི་ གློ་བུར་གྱི་དོན་ལུ་མེན། མི་ཅིག་ལུ་ ཁྲག་འཕྲལ་ལས་དགོ་པ་ཅིན་ སྨན་ཁང་ལུ་བརྒྱུད་འཕྲིན་གཏང་།",
  "Is it urgent?": "འཕྲལ་མགྱོགས་ཨིན་ན།",
  "This is not for emergencies. If someone needs blood urgently, call a hospital.":
    "འདི་ གློ་བུར་གྱི་དོན་ལུ་མེན། མི་ཅིག་ལུ་ ཁྲག་འཕྲལ་ལས་དགོ་པ་ཅིན་ སྨན་ཁང་ལུ་བརྒྱུད་འཕྲིན་གཏང་།",

  // Who can donate, and when
  "You can help everyone": "ཁྱོད་ཀྱིས་ མི་ག་ར་ལུ་ གྲོགས་རམ་འབད་ཚུགས།",
  "You can help {1} of 8 blood groups": "ཁྱོད་ཀྱིས་ ཁྲག་གི་སྡེ་ཚན་ 8 ལས་ {1} ལུ་ གྲོགས་རམ་འབད་ཚུགས།",
  "For red cells only. The hospital always tests and matches the blood first.":
    "ཁྲག་གི་ཕྲ་ཕུང་དམརཔོ་གི་དོན་ལུ་རྐྱངམ་ཅིག་ཨིན། སྨན་ཁང་གིས་ ཨ་རྟག་ར་ དང་པ་ར་ཁྲག་བརྟག་དཔྱད་འབད་དེ་ མཐུན་ག་བལྟཝ་ཨིན།",
  "Bring your ID card. Staff check your health before you donate.":
    "ངོ་སྤྲོད་ལག་ཁྱེར་འབག་ཤོག ཁྲག་མ་བྱིན་པའི་ཧེ་མ་ ལས་བྱེདཔ་གིས་ ཁྱོད་ཀྱི་གཟུགས་ཁམས་བརྟག་དཔྱད་འབད་འོང་།",
  "You can donate now": "ད་ལྟོ་ ཁྱོད་ཀྱིས་ ཁྲག་བྱིན་ཚུགས།",
  "You can’t donate now": "ད་ལྟོ་ ཁྱོད་ཀྱིས་ ཁྲག་བྱིན་མི་ཚུགས།",
  "1 day to go": "ཉིནམ་ 1 ལུས་ཡོད།",
  "{1} days to go": "ཉིནམ་ {1} ལུས་ཡོད།",
  "Your body is making new blood. You can offer again from {1}.":
    "ཁྱོད་ཀྱི་གཟུགས་ནང་ ཁྲག་གསརཔ་བཟོ་དོ། {1} ལས་འགོ་བཟུང་ ལོག་བཀོད་ཚུགས།",
  "Thank you for donating. You can offer again from {1}.":
    "ཁྲག་བྱིན་མི་ལུ་ བཀའ་དྲིན་ཆེ། {1} ལས་འགོ་བཟུང་ ལོག་བཀོད་ཚུགས།",
  "Choose a hospital below to offer your blood.": "ཁྱོད་ཀྱི་ཁྲག་བྱིན་ནི་ལུ་ འོག་ལུ་སྨན་ཁང་གདམ།",
  "{1} recorded that you can’t donate until {2}. Please contact them if you have questions.":
    "{2} ཚུན་ ཁྱོད་ཀྱིས་ཁྲག་བྱིན་མི་ཚུགས་ཟེར་ {1} གིས་བཀོད་ཡི། དྲི་བ་ཡོད་པ་ཅིན་ ཁོང་ལུ་འབྲེལ་བ་འཐབ་གནང་།",
  "{1} recorded that you can’t donate. Please contact them if you have questions.":
    "ཁྱོད་ཀྱིས་ཁྲག་བྱིན་མི་ཚུགས་ཟེར་ {1} གིས་བཀོད་ཡི། དྲི་བ་ཡོད་པ་ཅིན་ ཁོང་ལུ་འབྲེལ་བ་འཐབ་གནང་།",
  "A hospital recorded that this donor can't donate until {1}.":
    "{1} ཚུན་ ཁྲག་བྱིན་མི་འདི་གིས་ ཁྲག་བྱིན་མི་ཚུགས་ཟེར་ སྨན་ཁང་ཅིག་གིས་བཀོད་ཡི།",
  "A hospital recorded that this donor can't donate.":
    "ཁྲག་བྱིན་མི་འདི་གིས་ ཁྲག་བྱིན་མི་ཚུགས་ཟེར་ སྨན་ཁང་ཅིག་གིས་བཀོད་ཡི།",
  "This donor must wait. The waiting period ends on {1}.":
    "ཁྲག་བྱིན་མི་འདི་ སྒུག་དགོ སྒུག་ནིའི་དུས་ཚོད་ {1} ལུ་རྫོགསཔ་ཨིན།",
  "Some medicines need a prescription, which the store must check.":
    "སྨན་ལ་ལུ་ཅིག་ལུ་ དྲུང་འཚོའི་སྨན་ཡིག་དགོ དེ་ ཚོང་ཁང་གིས་བརྟག་དཔྱད་འབད་དགོ",

  // Blood groups
  "Blood group (the hospital will confirm it)": "ཁྲག་གི་སྡེ་ཚན་ (སྨན་ཁང་གིས་ ངེས་གཏན་བཟོ་འོང་)",
  "Your blood group is {1}. A hospital tested it when you donated, so it can’t be changed here.":
    "ཁྱོད་ཀྱི་ཁྲག་གི་སྡེ་ཚན་འདི་ {1} ཨིན། ཁྱོད་ཀྱིས་ཁྲག་བྱིན་པའི་སྐབས་ སྨན་ཁང་གིས་བརྟག་དཔྱད་འབད་ཡོདཔ་ལས་ ནཱ་ལུ་བསྒྱུར་མི་ཚུགས།",
  "A hospital has tested your blood group, so it can no longer be changed.":
    "སྨན་ཁང་གིས་ ཁྱོད་ཀྱི་ཁྲག་གི་སྡེ་ཚན་བརྟག་དཔྱད་འབད་ཡོདཔ་ལས་ ད་ལས་ཕར་བསྒྱུར་མི་ཚུགས།",

  // Consent and sharing details
  "I am 18 or older, and I agree to share these details with the hospital I chose.":
    "ང་ སྐྱེས་ལོ་ 18 ཡང་ན་ དེ་ལས་ལྷག་ཡོད། ང་གིས་གདམ་པའི་སྨན་ཁང་དང་གཅིག་ཁར་ རྒྱས་བཤད་འདི་ཚུ་ བརྗེ་སོར་འབད་ནི་ལུ་ ཁས་ལེན་འབདཝ་ཨིན།",
  "Please confirm your age and agree to share your details.":
    "ཁྱོད་ཀྱི་སྐྱེས་ལོ་ངེས་གཏན་བཟོ་སྟེ་ རྒྱས་བཤད་བརྗེ་སོར་འབད་ནི་ལུ་ ཁས་ལེན་འབད་གནང་།",
  "Your email address is not shared with hospitals. If you add it, an email service sends you alerts when your blood is needed. You can remove it at any time.":
    "ཁྱོད་ཀྱི་གློག་འཕྲིན་ཁ་བྱང་ སྨན་ཁང་ལུ་མི་སྟོན། བཙུགས་པ་ཅིན་ ཁྱོད་ཀྱི་ཁྲག་དགོ་པའི་སྐབས་ གློག་འཕྲིན་ཞབས་ཏོག་ཅིག་གིས་ བརྡ་གཏང་འོང་། ནམ་ཨིན་རུང་ བཏོན་གཏང་ཚུགས།",
  "We email you only when your blood is needed and you can donate, through an email service. Hospitals never see your address. To stop the emails, clear it and save.":
    "ཁྱོད་ཀྱི་ཁྲག་དགོ་སྟེ་ ཁྱོད་ཀྱིས་བྱིན་ཚུགས་པའི་སྐབས་རྐྱངམ་ཅིག་ གློག་འཕྲིན་ཞབས་ཏོག་ཅིག་ཐོག་ལས་ གློག་འཕྲིན་གཏངམ་ཨིན། སྨན་ཁང་གིས་ ཁྱོད་ཀྱི་ཁ་བྱང་ ནམ་ཡང་མི་མཐོང་། གློག་འཕྲིན་བཀག་ནི་ལུ་ ཁ་བྱང་བཏོན་བཏང་སྟེ་ སྲུངས།",
  "I can help": "ང་གིས་ གྲོགས་རམ་འབད་ཚུགས།",
  "“I can help” shares your name, blood group, city and phone number with that hospital only. It replaces any earlier offer.":
    "“ང་གིས་ གྲོགས་རམ་འབད་ཚུགས།” ཟེར་མི་གིས་ ཁྱོད་ཀྱི་མིང་དང་ ཁྲག་གི་སྡེ་ཚན་ ཁྲོམ་སྡེ་ བརྒྱུད་འཕྲིན་ཨང་ཚུ་ སྨན་ཁང་དེ་ལུ་རྐྱངམ་ཅིག་སྟོནམ་ཨིན། འདི་གིས་ ཧེ་མའི་ཞུ་བ་ཚབ་བཙུགསཔ་ཨིན།",

  // Yes or no to a donation
  "Did you donate blood at {1}?": "ཁྱོད་ཀྱིས་ {1} ལུ་ ཁྲག་བྱིན་ཡི་ག",
  "Recorded on {1}. Confirm it to get your ThraCoin.": "{1} ལུ་ ཐོ་བཀོད་འབད་ཡི། ThraCoin ཐོབ་ནི་ལུ་ ངེས་གཏན་བཟོ།",
  "Yes, I donated": "ཨིན། ང་གིས་ བྱིན་ཡི།",
  "This wasn’t me": "འདི་ ང་མེན།",
  "You said this wasn’t you": "འདི་ ཁྱོད་མེན་ཟེར་ ཁྱོད་ཀྱིས་སླབ་ཡི།",
  "Are you sure you did not donate at {1} on {2}? The hospital gets the ThraCoin back and must check the blood. This can’t be undone.":
    "ཁྱོད་ཀྱིས་ {2} ལུ་ {1} ནང་ ཁྲག་མ་བྱིནམ་ ངེས་གཏན་ཨིན་ན། སྨན་ཁང་ལུ་ ThraCoin ལོག་ཐོབ་འོང་། དེ་ལས་ སྨན་ཁང་གིས་ ཁྲག་དེ་བརྟག་དཔྱད་འབད་དགོ འདི་ ལོག་བསྒྱུར་མི་ཚུགས།",
  "Are you sure you did not donate at {1} on {2}? The hospital must then check the blood. This can’t be undone.":
    "ཁྱོད་ཀྱིས་ {2} ལུ་ {1} ནང་ ཁྲག་མ་བྱིནམ་ ངེས་གཏན་ཨིན་ན། དེ་ལས་ སྨན་ཁང་གིས་ ཁྲག་དེ་བརྟག་དཔྱད་འབད་དགོ འདི་ ལོག་བསྒྱུར་མི་ཚུགས།",
  "Removed from your record. The hospital will check whose blood it is.":
    "ཁྱོད་ཀྱི་ཐོ་ནང་ལས་ བཏོན་བཏང་ཡི། ཁྲག་འདི་ ག་གི་ཨིན་ན་ སྨན་ཁང་གིས་བརྟག་དཔྱད་འབད་འོང་།",

  // The standard alerts. An alert that staff write themselves stays in their words.
  'Hospitals are running low on your blood group. If you feel well and can donate, please choose a hospital and tap "I can help".':
    "ཁྱོད་ཀྱི་ཁྲག་གི་སྡེ་ཚན་ སྨན་ཁང་ཚུ་ནང་ ཉུང་སུ་སོང་ཡི། ཁྱོད་ གཟུགས་ཁམས་བཟང་སྟེ་ ཁྲག་བྱིན་ཚུགས་པ་ཅིན་ སྨན་ཁང་གདམ་སྟེ་ “ང་གིས་ གྲོགས་རམ་འབད་ཚུགས།” ཨེབ་གནང་།",
  '{1} in {2} needs blood within hours, and your blood group may help. If you feel well and can donate, please tap "I can help".':
    "{2} གི་ {1} ལུ་ ཆུ་ཚོད་དག་པ་ཅིག་ནང་ ཁྲག་དགོཔ་འདུག ཁྱོད་ཀྱི་ཁྲག་གི་སྡེ་ཚན་གྱིས་ ཕན་ཐོགས་ཚུགས་ནི་མས། ཁྱོད་ གཟུགས་ཁམས་བཟང་སྟེ་ ཁྲག་བྱིན་ཚུགས་པ་ཅིན་ “ང་གིས་ གྲོགས་རམ་འབད་ཚུགས།” ཨེབ་གནང་།",
  '{1} in {2} needs blood today, and your blood group may help. If you feel well and can donate, please tap "I can help".':
    "{2} གི་ {1} ལུ་ ད་རིས་ ཁྲག་དགོཔ་འདུག ཁྱོད་ཀྱི་ཁྲག་གི་སྡེ་ཚན་གྱིས་ ཕན་ཐོགས་ཚུགས་ནི་མས། ཁྱོད་ གཟུགས་ཁམས་བཟང་སྟེ་ ཁྲག་བྱིན་ཚུགས་པ་ཅིན་ “ང་གིས་ གྲོགས་རམ་འབད་ཚུགས།” ཨེབ་གནང་།",
  '{1} in {2} needs blood this week, and your blood group may help. If you feel well and can donate, please tap "I can help".':
    "{2} གི་ {1} ལུ་ ད་རེས་བདུན་ཕྲག་ནང་ ཁྲག་དགོཔ་འདུག ཁྱོད་ཀྱི་ཁྲག་གི་སྡེ་ཚན་གྱིས་ ཕན་ཐོགས་ཚུགས་ནི་མས། ཁྱོད་ གཟུགས་ཁམས་བཟང་སྟེ་ ཁྲག་བྱིན་ཚུགས་པ་ཅིན་ “ང་གིས་ གྲོགས་རམ་འབད་ཚུགས།” ཨེབ་གནང་།",
};
