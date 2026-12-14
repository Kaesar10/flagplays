// English version of the legal documents. Same structure and same block order
// as the Spanish source in legal-texts.js, so both languages stay in sync.

export const LEGAL_UPDATED_EN = '10 December 2026';

const SUPPORT = 'the support channel listed on the official FlagPlays listing on Google Play';
const REPO = 'https://github.com/Kaesar10/flagplays';

export const LEGAL_DOCS_EN = [
  {
    id: 'privacidad',
    title: 'Privacy policy',
    summary: 'What data FlagPlays processes. In short: none of it leaves your device.',
    updated: LEGAL_UPDATED_EN,
    blocks: [
      {
        t: 'note',
        text: 'Summary: FlagPlays does not collect, transmit or share personal data. Everything you create is stored only on your device.',
      },
      { t: 'h', text: '1. Data controller' },
      {
        t: 'p',
        text: 'FlagPlays is an open-source application for designing flag football plays. No user accounts are created and the application does not process payment data: any purchase is handled entirely by the corresponding distribution platform. For any privacy question you can use ' +
          SUPPORT +
          '.',
      },
      { t: 'h', text: '2. Data collected' },
      {
        t: 'p',
        text: 'None. The application does not collect personal data, does not create accounts and does not require registration. In particular:',
      },
      {
        t: 'ul',
        items: [
          'No analytics, advertising or tracking identifiers.',
          'No information is sent to our own servers or to third parties: the application works offline.',
          'No access to contacts, camera, microphone, location or files other than those the user explicitly chooses.',
        ],
      },
      { t: 'h', text: '3. Where data is stored' },
      {
        t: 'p',
        text: 'Plays, formations, routes, route trees, folders and preferences are stored only in your device’s local storage. There is no cloud copy and no synchronisation with servers.',
      },
      {
        t: 'p',
        text: 'If you uninstall the application or clear its data, that information is deleted and cannot be recovered, unless you previously exported a copy (PDF, PNG or the playbook as JSON).',
      },
      { t: 'h', text: '4. Permissions' },
      {
        t: 'ul',
        items: [
          'Storage (older Android versions only): to save the files you export.',
          'Image and video selection: only when you ask to import or trace a play from a photo; the file is processed on the device.',
          'Vibration: optional haptic feedback when saving.',
        ],
      },
      {
        t: 'p',
        text: 'The application does not request Internet access on Android and, on desktop, network traffic is blocked by design.',
      },
      { t: 'h', text: '5. Exports and sharing' },
      {
        t: 'p',
        text: 'Exports (PDF, PNG, JSON, links or printing) are generated on the device itself. They leave it only if you decide to share them or save them to another service. From that point, that service’s own privacy terms apply, which are outside FlagPlays.',
      },
      { t: 'h', text: '6. Minors' },
      {
        t: 'p',
        text: 'The application may be used in sports and educational settings with minors under the supervision of their coaches or guardians. As no data is collected, no personal information of minors is processed.',
      },
      { t: 'h', text: '7. Rights' },
      {
        t: 'p',
        text: 'As no personal data is processed on servers, the rights of access, rectification, erasure and portability are exercised directly on the device: you can view, export or delete all information from the application itself and from the system settings.',
      },
      {
        t: 'p',
        text: 'This policy has been drafted in accordance with Regulation (EU) 2016/679 (GDPR) and Spanish Organic Law 3/2018 (LOPDGDD). If any data processing is introduced in the future, it will be announced beforehand and the rights recognised by those rules will be honoured.',
      },
      { t: 'h', text: '8. Changes' },
      {
        t: 'p',
        text: 'If the application later includes any feature that processes data, this policy will be updated before it is launched and any necessary consent will be requested.',
      },
    ],
  },
  {
    id: 'terminos',
    title: 'Terms and conditions of use',
    summary: 'General conditions of use of the application and licence of use.',
    updated: LEGAL_UPDATED_EN,
    blocks: [
      { t: 'h', text: '1. Purpose and acceptance' },
      {
        t: 'p',
        text: 'These terms govern the use of FlagPlays, an application for designing, saving and exporting flag football plays. Installing, accessing or using the application implies acceptance of these conditions in their current version. If you do not accept them, do not use the application.',
      },
      { t: 'h', text: '2. Licence of use' },
      {
        t: 'p',
        text: 'A personal, non-exclusive and non-transferable licence of use is granted to use FlagPlays for sports, educational or coaching purposes, in any team, club, school or individual user, without territorial restriction.',
      },
      {
        t: 'p',
        text: 'The application is also distributed as open-source software. The source code is available at ' +
          REPO +
          ' and may be viewed, modified and reused under the licence published in that repository.',
      },
      { t: 'h', text: '3. Conditions of use' },
      {
        t: 'ul',
        items: [
          'Use the application lawfully and in accordance with these terms.',
          'Do not use it for unlawful activities or to harm third parties.',
          'Do not present the application as your own product or redistribute it for commercial purposes.',
          'Do not remove the authorship, licence or trademark notices of the project.',
        ],
      },
      { t: 'h', text: '4. Purchase and price' },
      {
        t: 'p',
        text: 'The application is distributed through its official channels. The price, payment method and purchase conditions, where applicable, are those shown by the corresponding distribution channel at the time of purchase. The purchase is handled entirely by that platform and is governed by its own conditions.',
      },
      { t: 'h', text: '5. Development version' },
      {
        t: 'p',
        text: 'The application is under active development. It may contain errors, change features or receive improvements without prior notice, and permanent availability of every feature is not guaranteed.',
      },
      { t: 'h', text: '6. User-created content' },
      {
        t: 'p',
        text: 'The plays, formations, routes, notes and any other content you create belong to you. No rights are claimed over them and they remain only on your device. You are responsible for their use and for any backups you decide to keep.',
      },
      { t: 'h', text: '7. Intellectual property' },
      {
        t: 'p',
        text: 'The application’s name, design, texts, icons and the source code of this project belong to the FlagPlays project. Third-party trademarks and content mentioned (for example, play-system names or sports organisations) belong to their respective owners. This application is not affiliated with, sponsored by or endorsed by any of those organisations.',
      },
      { t: 'h', text: '8. Warranties and liability' },
      {
        t: 'p',
        text: 'The application is provided “as is” and “as available”, without warranty of uninterrupted operation or freedom from errors. To the extent permitted by law, no liability is accepted for indirect damages, for loss of data resulting from deletion or device failure, or for sporting decisions made on the basis of plays designed with the application.',
      },
      {
        t: 'p',
        text: 'The user is responsible for keeping backup copies of their playbook using the available exports.',
      },
      { t: 'h', text: '9. Updates and amendments' },
      {
        t: 'p',
        text: 'These terms may be updated to reflect changes in the application or in applicable regulations. The version in force is always the one shown by the application and, where the change is substantial, acceptance will be requested again.',
      },
      { t: 'h', text: '10. Governing law and dispute resolution' },
      {
        t: 'p',
        text: 'These conditions are governed by Spanish law. Any dispute arising from the use of the application will be submitted to the competent courts and tribunals under applicable regulations, always respecting the rights granted to consumers by law.',
      },
      { t: 'h', text: '11. Acceptance' },
      {
        t: 'p',
        text: 'To use FlagPlays you must read and accept these terms and the privacy policy.',
      },
    ],
  },
  {
    id: 'aviso-legal',
    title: 'Legal notice',
    summary: 'Ownership, conditions of access and intellectual property.',
    updated: LEGAL_UPDATED_EN,
    blocks: [
      { t: 'h', text: '1. Identification' },
      {
        t: 'p',
        text: 'FlagPlays is a free and open-source software project for designing flag football plays. The application is distributed through its official channels and contains no advertising.',
      },
      { t: 'h', text: '2. Purpose' },
      {
        t: 'p',
        text: 'The application allows you to draw, save, print and share flag football plays, as well as manage a play catalog and reference wristbands. Its purpose is exclusively sporting, educational and coaching-related.',
      },
      { t: 'h', text: '3. Conditions of access and use' },
      {
        t: 'p',
        text: 'Under Law 34/2002 of 11 July on Information Society Services and Electronic Commerce (LSSI-CE), you are informed that the application is distributed through third-party platforms and this site. The conditions and the purchase price, where applicable, are those shown by the corresponding distribution channel.',
      },
      {
        t: 'p',
        text: 'Access to the application does not require registration. The user undertakes to make diligent and lawful use of the application and of the materials generated with it, in accordance with the terms and conditions of use.',
      },
      { t: 'h', text: '4. Intellectual and industrial property' },
      {
        t: 'p',
        text: 'The application’s design, source code, texts, icons and other proprietary elements are protected by intellectual and industrial property law. Their consultation and reuse are permitted under the licence of the project repository.',
      },
      {
        t: 'p',
        text: 'Reproduction, distribution or transformation of the project’s elements for commercial exploitation without express authorisation is prohibited.',
      },
      { t: 'h', text: '5. Exclusion of liability' },
      {
        t: 'p',
        text: 'Uninterrupted availability of the application and the absence of errors are not guaranteed. Neither is the accuracy of the plays created by the user nor their suitability for a specific competition. Use of the application does not replace the coach’s technical judgement.',
      },
      { t: 'h', text: '6. Links' },
      {
        t: 'p',
        text: 'The application does not include links that collect personal data. Any external link is provided for information only and does not imply any relationship with the linked site.',
      },
      { t: 'h', text: '7. Governing law and jurisdiction' },
      {
        t: 'p',
        text: 'These conditions are governed by Spanish law. Any dispute will be submitted to the courts and tribunals competent under applicable regulations.',
      },
    ],
  },
  {
    id: 'licencia',
    title: 'Licence of use and credits',
    summary: 'What you may do with the application, what you may not, and where its contents come from.',
    updated: LEGAL_UPDATED_EN,
    blocks: [
      { t: 'h', text: '1. Licence of use' },
      {
        t: 'p',
        text: 'A personal, non-exclusive and non-transferable licence of use is granted to use FlagPlays for sports, educational or coaching purposes. The licence does not cover commercial exploitation of the application by the user.',
      },
      { t: 'h', text: '2. Open source' },
      {
        t: 'p',
        text: 'The source code is published at ' +
          REPO +
          '. It may be viewed, modified and reused under the licence stated in that repository, keeping the authorship and licence notices.',
      },
      { t: 'h', text: '3. What is not allowed' },
      {
        t: 'ul',
        items: [
          'Redistributing the application or selling it outside the official channels.',
          'Removing authorship or licence notices.',
          'Presenting the project as your own product.',
        ],
      },
      { t: 'h', text: '4. Credits and third-party content' },
      {
        t: 'ul',
        items: [
          'The font metrics used to generate PDFs come from Adobe’s public AFM metrics.',
          'The icons and graphics are our own, created for the application.',
          'Play-system names and sports organisations that may be mentioned belong to their owners and are used descriptively.',
        ],
      },
      { t: 'h', text: '5. Support' },
      {
        t: 'p',
        text: 'Questions, issues and suggestions are handled through ' + SUPPORT + '.',
      },
    ],
  },
  {
    id: 'datos-play',
    title: 'Data safety (Google Play)',
    summary: 'Data declaration matching what is published on the Play listing.',
    updated: LEGAL_UPDATED_EN,
    blocks: [
      { t: 'h', text: 'Summary for the Play listing' },
      {
        t: 'ul',
        items: [
          'No personal data is collected.',
          'No data is shared with third parties.',
          'All data is stored on the device.',
          'No Internet access is requested on Android.',
        ],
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
