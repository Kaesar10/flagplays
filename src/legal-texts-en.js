// English version of the legal documents. Same structure and same block order
// as the Spanish source in legal-texts.js, so both languages stay in sync.

export const LEGAL_UPDATED_EN = '22 December 2026';

// Same identity details as LEGAL_TITULAR in legal-texts.js.
const T = {
  app: 'FlagPlays',
  titular: 'César Enrique Frías Ramos',
  nif: '79203555L',
  direccion: 'C/ Picador José Morales Chocolate 25, 41800 Sanlúcar la Mayor (Seville), Spain',
  email: 'kaesar10@gmail.com',
  web: 'https://flagplays.onrender.com',
  repo: 'https://github.com/Kaesar10/flagplays',
};

export const LEGAL_DOCS_EN = [
  {
    id: 'privacidad',
    title: 'Privacy policy',
    summary: 'What data FlagPlays processes when you use the app and when you buy a licence online.',
    updated: LEGAL_UPDATED_EN,
    blocks: [
      {
        t: 'note',
        text: 'Summary: the application runs on your device and does not send your plays anywhere. In the online shop, we process — together with Stripe and our hosting provider — the data needed to take payment and give you access to the downloads.',
      },
      { t: 'h', text: '1. Data controller' },
      {
        t: 'p',
        text: 'The data controller is ' + T.titular + ', NIF ' + T.nif + ', with address at ' + T.direccion + '. For any privacy question, write to ' + T.email + '.',
      },
      { t: 'h', text: '2. The application: your plays stay on your device' },
      {
        t: 'p',
        text: 'The application does not create accounts and does not require registration. Plays, formations, routes, trees, folders and preferences are stored only on your device. The application does not include analytics, advertising or tracking identifiers, and your content is not sent to our servers or to third parties. The Android version does not request Internet access and the desktop version blocks network traffic by design.',
      },
      { t: 'h', text: '3. The online shop: what data we process' },
      {
        t: 'p',
        text: 'When you buy a licence at ' + T.web + ' we process the email address associated with the payment, the Stripe session identifier, the amount, currency, payment status and date, and the technical data needed to serve the website (such as your IP address or request data in server logs). We may use that email to send you the order confirmation and download link, and to recover your access if you lose it. We do not receive or store your full card number or bank credentials: that data is entered on Stripe. If you accept immediate delivery, we record that acceptance and its date in the payment session.',
      },
      { t: 'h', text: '4. Purposes and legal bases' },
      {
        t: 'ul',
        items: [
          'To manage the purchase, verify payment and give you access to the downloads: performance of the contract (Art. 6(1)(b) GDPR).',
          'To send the order confirmation and download link, and to allow access recovery: performance of the contract (Art. 6(1)(b) GDPR).',
          'To handle incidents, refunds and data-rights requests: performance of the contract and compliance with legal obligations (Art. 6(1)(b) and 6(1)(c) GDPR).',
          'To keep invoices and transaction records: accounting and tax legal obligations (Art. 6(1)(c) GDPR).',
          'To keep the website secure and prevent fraud: legitimate interest (Art. 6(1)(f) GDPR).',
          'To measure website usage with Google Analytics 4: consent (Art. 6(1)(a) GDPR), which you can withdraw at any time from “Cookie preferences”.',
          'We do not carry out marketing or profiling with your data.',
        ],
      },
      { t: 'h', text: '5. Providers and recipients' },
      {
        t: 'p',
        text: 'We use Stripe Payments Europe, Ltd. to process payments and Render Services, Inc. as our hosting provider. Both process data on our behalf as processors, except for processing they carry out under their own legal obligations. For purchase emails we may use Brevo (Sendinblue GmbH, Germany) or Resend (Plus Five Five, Inc., United States) as sending processors. If you accept analytics, Google Ireland Limited processes website usage data as a processor. We may also disclose data to public authorities, courts or law enforcement when there is a legal obligation to do so. Some of these providers may process data outside the European Economic Area with safeguards such as the European Commission’s standard contractual clauses or an equivalent protection framework.',
      },
      { t: 'h', text: '6. How long we keep it' },
      {
        t: 'p',
        text: 'Purchase data is kept for the duration of the relationship and, afterwards, for the statutory limitation periods and accounting and tax obligations (generally six years). Technical server logs are kept only for as long as necessary for security and maintenance, as determined by the hosting provider. When the data is no longer needed, it is deleted or anonymised.',
      },
      { t: 'h', text: '7. Your rights' },
      {
        t: 'p',
        text: 'You may exercise your rights of access, rectification, erasure, restriction of processing, portability and objection by writing to ' + T.email + ' from the address you used to purchase, stating your request. If you believe your request has not been handled correctly, you may lodge a complaint with the Spanish Data Protection Agency (www.aepd.es).',
      },
      { t: 'h', text: '8. Minors and changes' },
      {
        t: 'p',
        text: 'Purchases on the website are intended for people aged 18 or over. The application may be used in sports and educational settings with minors under the supervision of their coaches or guardians. If we change the way we process data, we will update this policy before applying the change and, where required, ask for your consent.',
      },
      { t: 'h', text: '9. Cookies' },
      {
        t: 'p',
        text: 'The website uses its own technical storage to remember your privacy and interface preferences; it is not used to identify you. If you accept the cookie notice, we load Google Analytics 4 to measure visits and button usage; if you reject it, no analytics tool is loaded. You can change your choice at any time from “Cookie preferences” in the footer. Payment is completed on Stripe’s domain, which may use its own technical or anti-fraud cookies under its privacy policy. The installed application does not use cookies or analytics.',
      },
    ],
  },
  {
    id: 'terminos',
    title: 'Terms and conditions of use',
    summary: 'Conditions of use, purchase of the licence, payment, immediate delivery and warranties.',
    updated: LEGAL_UPDATED_EN,
    blocks: [
      { t: 'h', text: '1. Purpose and acceptance' },
      {
        t: 'p',
        text: 'These terms govern the use of FlagPlays, an application for designing, saving and exporting flag football plays, and the purchase of its licence at ' + T.web + '. By using the application or completing a purchase you accept these terms in their current version. If you do not agree, do not use the application and do not make a purchase.',
      },
      { t: 'h', text: '2. Seller and contact' },
      {
        t: 'p',
        text: 'The owner of FlagPlays is ' + T.titular + ', NIF ' + T.nif + ', with address at ' + T.direccion + '. Contact and support email: ' + T.email + '.',
      },
      { t: 'h', text: '3. Licence of use' },
      {
        t: 'p',
        text: 'A purchase grants a personal, non-exclusive and non-transferable licence to use FlagPlays for sports, educational or coaching purposes, in any team, club, school or individual user, without territorial restriction. You may install and use the application on the devices of the same person or team. The licence does not cover resale, redistribution, transfer to third parties outside your team or commercial exploitation of the application.',
      },
      {
        t: 'p',
        text: 'The source code is published at ' + T.repo + ' for transparency purposes. Unless the repository contains an express licence stating otherwise, that publication does not grant rights of use, modification or redistribution other than those necessary to use the application under these terms.',
      },
      { t: 'h', text: '4. Purchase, price and payment' },
      {
        t: 'ul',
        items: [
          'The FlagPlays licence costs EUR 29.00, in a single payment and without a subscription. The total amount and any applicable taxes are shown before you confirm payment.',
          'Payment is processed by the Stripe checkout. By confirming, you also accept the terms Stripe shows during checkout.',
          'The purchase is formalised when Stripe confirms payment. We then take you to the page from which you can download the Windows and Android versions and the portable folder. We may also send the download link to the email address you used to pay, and you can recover it from the website by entering that email address.',
          'The licence does not renew automatically and does not generate recurring charges.',
        ],
      },
      { t: 'h', text: '5. Immediate delivery and right of withdrawal' },
      {
        t: 'p',
        text: 'FlagPlays is digital content and is supplied immediately by download. Before paying, you must expressly tick a separate box by which you request immediate supply and acknowledge that, once the download has begun, you lose your 14-day right of withdrawal (Article 103(m) of the Spanish General Act for the Protection of Consumers and Users, TRLGDCU). Without that consent the purchase is not completed.',
      },
      {
        t: 'p',
        text: 'If you have not yet started the download and wish to withdraw, write to ' + T.email + ' stating the email address you used to purchase and the date. The waiver of withdrawal after the download has begun does not affect your rights for lack of conformity or any rights granted to you by mandatory law.',
      },
      { t: 'h', text: '6. Warranties, lack of conformity and liability' },
      {
        t: 'p',
        text: 'The application is offered with the statutory warranty of conformity applicable to consumers. If the product does not conform to what was agreed, you may request bringing it into conformity, a reduction in the price or termination of the contract under the law. To the extent not covered by mandatory rules, the application is provided “as is” and we are not liable for indirect damage, loss of data resulting from deletion or device failure, or sporting decisions made on the basis of plays designed with the application.',
      },
      {
        t: 'p',
        text: 'The user is responsible for keeping backup copies of their playbook using the available exports.',
      },
      { t: 'h', text: '7. User-created content' },
      {
        t: 'p',
        text: 'The plays, formations, routes, notes and any other content you create belong to you. No rights are claimed over them and they remain only on your device. You are responsible for their use and for any backups you decide to keep.',
      },
      { t: 'h', text: '8. Intellectual property' },
      {
        t: 'p',
        text: 'The FlagPlays name, its design, texts, icons, source code and other proprietary elements belong to their owner or are used with authorisation. Third-party trademarks and content mentioned belong to their respective owners; this application is not affiliated with, sponsored by or endorsed by any sports federation or organisation. Removing authorship, licence or trademark notices is not permitted.',
      },
      { t: 'h', text: '9. Development version and updates' },
      {
        t: 'p',
        text: 'The application is under active development: it may contain errors, change features or receive improvements. The licence is perpetual for the version purchased and the updates that are published. Uninterrupted availability of online services outside the application, and an unchanging format for exported files, are not guaranteed.',
      },
      { t: 'h', text: '10. Changes, governing law and disputes' },
      {
        t: 'p',
        text: 'We may update these terms to reflect changes in the application or in applicable law. The version in force is the one published on the website and in the application; a change affecting a contract already concluded will not apply retroactively to the consumer’s detriment. These terms are governed by Spanish law. For any dispute with consumers, the courts and tribunals determined by law will have jurisdiction, always respecting the rights granted to consumers by law.',
      },
      { t: 'h', text: '11. Acceptance' },
      {
        t: 'p',
        text: 'By completing the purchase you declare that you have read and accepted these terms, the privacy policy and the legal notice. Express acceptance of immediate supply and of the loss of the right of withdrawal is collected in a separate box before payment.',
      },
    ],
  },
  {
    id: 'aviso-legal',
    title: 'Legal notice',
    summary: 'Ownership of the site, seller details, conditions of access and intellectual property.',
    updated: LEGAL_UPDATED_EN,
    blocks: [
      { t: 'h', text: '1. Identification of the owner' },
      {
        t: 'p',
        text: 'Owner of the website and of the FlagPlays application: ' + T.titular + ', a natural person (self-employed), NIF ' + T.nif + ', with address at ' + T.direccion + '. Email: ' + T.email + '. Trade name: FlagPlays.',
      },
      { t: 'h', text: '2. Purpose' },
      {
        t: 'p',
        text: 'This website provides information about FlagPlays, lets you try the application and allows you to buy a licence of use. The application is intended for designing flag football plays for sporting, educational and coaching purposes.',
      },
      { t: 'h', text: '3. Conditions of access and use (LSSI)' },
      {
        t: 'p',
        text: 'In compliance with Spanish Law 34/2002 of 11 July on Information Society Services and Electronic Commerce (LSSI-CE), you are informed that this website is owned by the person identified above. Access to the website is free and does not require registration. Use of the website and of the application is governed by the terms and conditions of use.',
      },
      {
        t: 'p',
        text: 'The user undertakes to make diligent and lawful use of the website and of the materials generated with the application, and not to take any action that damages the site or prevents its normal operation.',
      },
      { t: 'h', text: '4. Price, payment and purchase' },
      {
        t: 'p',
        text: 'The FlagPlays licence is offered for EUR 29.00, as a single payment, through the Stripe payment gateway. The conditions of purchase, immediate delivery and withdrawal are set out in the terms and conditions. The owner may change the price for future purchases; the applicable price is the one shown before payment is confirmed.',
      },
      { t: 'h', text: '5. Intellectual and industrial property' },
      {
        t: 'p',
        text: 'The design of the website and of the application, its source code, texts, icons, graphics and other proprietary elements are protected by intellectual and industrial property law and belong to their owner. The source code is published in a public GitHub repository; unless an express licence, assignment or authorisation for commercial exploitation is stated, that publication implies no such right. Third-party trademarks and content mentioned belong to their respective owners.',
      },
      {
        t: 'p',
        text: 'Unauthorised reproduction, distribution, public communication or transformation of those contents is prohibited.',
      },
      { t: 'h', text: '6. Exclusion of liability' },
      {
        t: 'p',
        text: 'Uninterrupted availability of the website and freedom from errors are not guaranteed. Neither is the accuracy of the plays created by the user nor their suitability for a specific competition guaranteed. Use of the application does not replace the coach’s technical judgement.',
      },
      { t: 'h', text: '7. External links' },
      {
        t: 'p',
        text: 'The website may include links to third-party services (for example, Stripe or GitHub). We are not responsible for their content or privacy policies. Purchases are also governed by the terms Stripe displays on its payment page.',
      },
      { t: 'h', text: '8. Governing law and jurisdiction' },
      {
        t: 'p',
        text: 'These conditions are governed by Spanish law. For any dispute with consumers, the courts and tribunals determined by law will have jurisdiction; where the user is a consumer, they are not deprived of the protection afforded by mandatory rules of their country of residence.',
      },
    ],
  },
  {
    id: 'licencia',
    title: 'Licence of use and credits',
    summary: 'Scope of the FlagPlays licence, permitted uses and content credits.',
    updated: LEGAL_UPDATED_EN,
    blocks: [
      { t: 'h', text: '1. Licence of use' },
      {
        t: 'p',
        text: 'Purchasing FlagPlays grants the buyer a personal, non-exclusive and non-transferable licence to use the application for sports, educational or coaching purposes, without territorial restriction. The licence is perpetual for the version purchased and the updates that are published, has no subscription and does not entitle the buyer to a refund once the download has begun, without prejudice to rights for lack of conformity and to the terms and conditions.',
      },
      { t: 'h', text: '2. Permitted use' },
      {
        t: 'p',
        text: 'You may install and use the application on your devices and on those of the team or club you work for, and export plays for your sporting or educational use. You may make backup copies of your data.',
      },
      { t: 'h', text: '3. What is not permitted' },
      {
        t: 'ul',
        items: [
          'Selling, renting, transferring or redistributing the application or its licences to third parties outside your team.',
          'Publishing the application as your own product or removing authorship, licence or trademark notices.',
          'Using the application for unlawful activities or commercially exploiting it without the owner’s written authorisation.',
          'Circumventing technical limits or access controls of the online shop.',
        ],
      },
      { t: 'h', text: '4. Source code' },
      {
        t: 'p',
        text: 'The source code is published at ' + T.repo + ' for transparency purposes. Unless the repository contains an express licence stating otherwise, that publication does not grant rights of use, modification or redistribution other than those necessary to use the application under these terms.',
      },
      { t: 'h', text: '5. Credits and third-party content' },
      {
        t: 'ul',
        items: [
          'The font metrics used to generate PDFs come from Adobe’s public AFM metrics.',
          'The icons and graphics are our own, created for the application.',
          'Play-system names and sports organisations that may be mentioned belong to their owners and are used descriptively.',
          'The landing page photographs are third-party works used with visible credit: “Miho on an American football field”, by nickgraywfu (Flickr, CC BY-SA 2.0); “Huntington Bank Stadium Aerial”, by Lectrician2 (Wikimedia Commons, CC BY-SA 4.0); and “Flag football champs crowned”, by USAG-Humphreys (Flickr, CC BY 2.0). They are shown resized, cropped and colour-adjusted; links to the sources and licences are in the website footer.',
        ],
      },
      { t: 'h', text: '6. Support' },
      {
        t: 'p',
        text: 'Questions, issues and suggestions are handled at ' + T.email + '. Support aims to reply within a reasonable time on business days.',
      },
    ],
  },
  {
    id: 'datos-play',
    title: 'Data safety (Google Play)',
    summary: 'Data declaration for the Android application matching what is published on the Play listing.',
    updated: LEGAL_UPDATED_EN,
    blocks: [
      { t: 'h', text: 'Summary for the Play listing' },
      {
        t: 'ul',
        items: [
          'The application does not collect personal data.',
          'The application does not share data with third parties.',
          'All application data is stored on the device.',
          'The Android application does not request Internet access.',
        ],
      },
      {
        t: 'note',
        text: 'Scope: this declaration applies only to the Android application distributed on Google Play. The purchase of the licence on the website and the related data processing are described in the privacy policy; the application does not make those purchases and does not access that data.',
      },
      { t: 'h', text: 'Data accessed' },
      {
        t: 'p',
        text: 'Only the files the user explicitly selects (images to trace a play) are accessed, and they are processed on the device. Nothing is sent off it.',
      },
      { t: 'h', text: 'Security' },
      {
        t: 'p',
        text: 'Information is stored in the application’s local storage. Uninstalling the application or clearing its data deletes it permanently from the device.',
      },
      { t: 'h', text: 'Data deletion' },
      {
        t: 'p',
        text: 'The user can delete any play from within the application and all data by uninstalling the application or clearing its storage from the system settings.',
      },
    ],
  },
];
