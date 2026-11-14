# Attendance, check-in, visitor management, workplace-experience and employee-monitoring software: what office buyers expect, and the integrations around it

Research date: 2026-11-15. Product context: "Roomlog" is a local, camera-based office activity monitor. It gives each person an anonymous number per video (no identity) and logs enter/exit at marked doors, posture (sit/stand/walk), phone use and calls, and computer work as an event log. It keeps no video by default and has a browser dashboard. It has no identity, check-in, accounts, alerts or integrations yet.

Source-quality note: most feature and price data comes from vendor pages (self-interested) or from aggregator and competitor review sites, which often disagree. Each item below says which kind of source it is. Prices are list prices current at the date shown and change often.

---

## 1. Attendance and check-in systems: what they record, how they handle identity, hybrid/RTO reporting, shifts, accuracy, pricing

### Takeaway
The market splits into three identity models. (a) Biometric terminals (ZKTeco, Hikvision, Suprema) and CCTV face-recognition software record named clock-in/out punches and feed shift, overtime and payroll rules. (b) Badge and access-control systems (Kisi, Verkada, Kastle, Brivo, HID) record named door events, and buyers now reuse them as attendance data, as Dell did for RTO enforcement. (c) Workplace apps (Envoy, Kadence, Officely, deskbird, Robin, Microsoft Places, Google Calendar) record self-declared or automatic check-ins (QR, Wi-Fi, geofence, badge) and report office days against a hybrid policy. Anonymous counting (the Kastle barometer, occupancy sensors) is a fourth model used for space and trend analytics, not for individual attendance. Buyer demand for attendance measurement grew sharply in 2025: CBRE found 69% of firms measure policy compliance, up from 45%.

### Cited Findings

**Biometric face/fingerprint attendance terminals (named identity, biometric templates)**
- Hikvision says its MinMoe face terminals "can reach an amazing recognition speed of 0.2 seconds, with the accuracy rate of over 99%" and have "embedded face image anti-spoofing technology". This is a vendor claim. — [Hikvision DS-K1T606 product page](https://www.hikvision.com/en/Products/Access-Control/Terminal/DS-K1T606)
- The ZKTeco SpeedFace-V5L datasheet claims an "Anti-spoofing algorithm against print attack (laser, color and B/W photos), videos attack and 3D mask attack". This is a vendor claim. — [ZKTeco hybrid biometric product list](https://www.zkteco.com/en/HybridBiometric4ZM?page=1)
- ZKTeco's visible-light face recognition (VLFR) does liveness detection "by learning how to differentiate lighting, texture and resolution" (trade press repeating the vendor). — [Security SA, "Visible light facial recognition"](https://securitysa.com/9434a)
- Suprema FaceStation 2 is described as having "infra-red based fake face blocking technology" and 3,000 matches/sec. **Dated**: this is an old trade-show roundup with no accuracy figure. — [asmag](https://www.asmag.com/showpost/31577.aspx)
- I found no independent benchmark (NIST FRVT, iBeta PAD certification, or third-party false-accept/false-reject rates) for ZKTeco, Hikvision or Suprema terminals. All accuracy figures above are vendor claims. (See Gaps.)
- ZKTeco's attendance software, BioTime / ZKBio Time, has these features. **Scheduling**: multiple timetables, cross-midnight shifts, shift cycles, auto shifts, temporary schedules, and roster import from Excel. **Overtime**: modes based on punch times or on approved OT requests, plus multiple OT levels for payroll. **Exports**: payroll and salary reports in CSV/PDF/XLS, and "Auto Export of Attendance Report" in 9.5. Features differ by version (8.0, 8.5, 9.5). — [BioTime introduction guide](https://www.scribd.com/document/449463202/BioTime-Introduction-Guide-pdf); [BioTime 8.5 datasheet](https://zahabi.net/wp-content/uploads/2024/02/BioTime-8.5-Datasheet.pdf); [BioTime 9.5 (reseller)](https://alnahar.net/zkteco-biotime-9-5/); [ZKBio Time, zkteco.eu](https://zkteco.eu/node/2892)
- Third parties sell connectors that move ZKTeco punches into cloud time-tracking and ERP systems: ClockIt for the cloud, and a community BioTime-to-ERPNext integration. — [ClockIt ZKTeco integration](https://get.clockit.io/features/integrations/zkteko); [Frappe forum, BioTime–ERPNext](https://discuss.frappe.io/t/zkteco-zkbio-biotime-integration-with-erpnext/155874)
- **Biometric/legal flag:** every product in this group stores face or fingerprint templates linked to named employees. That is biometric processing (for example, special-category data under GDPR, and Illinois BIPA-type statutes in the US). This is a flag only; the legal researcher covers it in depth.
- **Procurement flag:** Hikvision and Dahua video-surveillance equipment is on the FCC Covered List under NDAA §889. New FCC equipment authorizations are barred for uses including public safety, government-facility security and critical-infrastructure surveillance. A court upheld the listing, but the scope may narrow when the FCC revisits "critical infrastructure". Status is from 2022–2024 sources; I found no 2025–26 update. — [SIA on FCC rules](https://www.securityindustry.org/2022/11/29/fcc-adopts-new-rules-implementing-the-secure-equipment-act-of-2021/); [CRS Legal Sidebar](https://www.everycrsreport.com/reports/LSB10895.html); [Cooley, 2024 court ruling](https://www.cooley.com/news/insight/2024/2024-04-09-court-instructs-fcc-to-amend-definition-of-critical-infrastructure-in-equipment-authorization-order)

**Camera/CCTV-based attendance products (closest analogue to Roomlog, but identity-based)**
- CCTV-attendance software runs face recognition on existing IP cameras at entrances and writes timestamps to a database. Attendance reports are generated "from data captured by CCTV or IP cameras". — [TimeTec blog, where CCTV face recognition works for attendance](https://www.timeteccloud.com/blog/?p=2806); [RealCoderz blog (Feb 2026)](https://realcoderz-us.blogspot.com/2026/02/cctv-based-attendance-system-ai-powered.html)
- TimeTec, which sells both kinds of product, says dedicated face devices are "better suited for attendance tracking due to their specialized design" when accuracy matters. It recommends CCTV-based setups for "flexibility in terms of coverage and high-traffic areas". — [TimeTec, CCTV vs face recognition device](https://www.timeteccloud.com/blog/?p=2798)
- Tanca's AI camera claims 99.7% accuracy, 0.25 s recognition and offline operation (vendor claim, unverified). — [Tanca AI camera](https://tanca.io/de/ai-camera)
- dIA Smart Office sells face-recognition AI that "works together with IP cameras or CCTV systems". — [dIA Smart Office](https://www.dia.co.th/?p=2219)
- Truein's 2026 buyer's guide notes that vendors use different names for similar products and that some add "liveliness" detection against spoofing. — [Truein, how to choose a face recognition attendance system](https://truein.com/blogs/how-to-choose-face-recognition-attendance-system)

**Badge/access-control systems as attendance sources**
- Kisi supports SAML SSO and SCIM 2.0 provisioning with Microsoft Entra ID, JumpCloud, Okta and OneLogin. It also lists webhooks, including Zapier webhooks, as an integration area. — [Kisi docs, feature matrix](https://docs.kisi.io/references/plans_and_features/feature_matrix)
- Kisi pricing: Kisi's own comparison page says software "starting at $99/month, hardware separate". Third-party listings disagree on the model (per user vs per door/location), and I found no official per-door price. — [Kisi vs Verkada (Kisi page)](https://www.getkisi.com/access-control-systems-comparison/kisi-vs-verkada); [GetApp Kisi listing](https://www.getapp.com/physical-security-software/a/kisi)
- Kastle's Back to Work Barometer is built from "anonymized Kastle keycard, fob, and mobile app access data" across 10 major US metros. This shows badge data serving as an anonymous attendance index. — [Kastle barometer page](https://www.kastle.com/safety-wellness/getting-america-back-to-work/)
- **Dated (May 2024):** Dell used badge swipes plus VPN monitoring to give hybrid staff color-coded ratings (blue/green/yellow/red). Hybrid staff were expected on site 39 days per quarter. The stated aim was to deter "coffee badging" (swiping in, then leaving). Weekly site-visit data was to be shown to employees through HR software. — [The Register](https://www.theregister.com/2024/05/08/dell_return_office/); [Fortune](https://fortune.com/2024/05/16/dell-hybrid-employees-who-dont-show-up-to-the-office-enough-are-getting-a-literal-red-flag/)

**Workplace apps: QR / Wi-Fi / geofence / calendar presence and hybrid-policy reporting**
- Envoy list prices: Visitors Premium $362/location/month (annual), Reservations (desks/rooms/parking) $5 per bookable resource/month, and Response (safety/mustering) $2/user/month. A separate platform fee is "excluded" and not published. Reservations includes "auto-release for missed check-ins". — [Envoy pricing](https://envoy.com/pricing)
- Third-party reports of Envoy prices vary ($249–$362 per location for Visitors), and the platform fee is not disclosed. — [Vendr Envoy marketplace](https://www.vendr.com/marketplace/envoy)
- Envoy can check employees in automatically when they join workplace Wi-Fi, through network/access integrations such as Cisco Meraki and Aruba, and feeds that data to its workplace dashboard. — [Envoy blog, most-loved integrations](https://envoy.com/workplace-compliance-security-safety/envoy-most-loved-integrations)
- Kadence for HR: "Monitor office attendance, space capacity and booking habits as they happen", "Policy compliance reporting", "See whether the policy is working, by team and by location", and AI suggestions for in-person team days. Its HRIS sync "keeps the roster current and cancels bookings on leave". Pricing is quote-only. — [Kadence for HR](https://kadence.co/hr-professionals/)
- Kadence's Insights Plus add-on reports compliance against an in-office goal (for example, three days a week). Automatic check-ins come from the "Kadence Agent" on the office network. — [Kadence hybrid coordination](https://kadence.co/hybrid-working-coordination/)
- Officely is described as logging attendance against the hybrid policy and flagging gaps by team. A competitor's comparison says Officely lacks a rules engine, a real floor-plan editor and deep analytics. The same comparison describes Robin as the analytics-heavy option, with KPIs, an in-person meeting scorecard, badge data and sensor integration. — [Elia, Officely vs Robin (competitor)](https://www.elia.io/blog/officely-vs-robin)
- Officely pricing per Capterra: Simple Desk Booking $2.50/user/month and Flexible Work Enablement $4/user/month. — [Capterra Officely pricing](https://www.capterra.com/p/240855/Officely/pricing/)
- deskbird's own comparison page lists pricing from €2.75/user/month (annual). A review site describes office-day targets, team schedules, and attendance tracking with geofence and QR check-ins. — [deskbird vs Officely (deskbird page)](https://www.deskbird.com/compare/deskbird-vs-officely); [People Managing People, deskbird vs Officely](https://peoplemanagingpeople.com/tools/deskbird-vs-officely/)
- **Microsoft Places/Teams Wi-Fi check-in (rolling out June 2026)** sets a user's work location automatically when the device joins an admin-designated office network. The employer enables it at tenant level, and employees control check-in and presence sharing and can override it. Microsoft says it "does not track or retain employees' movements or location history"; Help Net Security adds "At least for now". "Privacy advocates and labor groups have already flagged" that employers control enablement. — [Help Net Security, 15 Jun 2026](https://www.helpnetsecurity.com/2026/06/15/microsoft-teams-workplace-wi-fi-check-in/)
- Secondary coverage says Microsoft positions Wi-Fi check-in for coordination rather than compliance. Commentators say it makes coffee badging harder because presence is tracked through connected hours. — [TechSpot](https://www.techspot.com/news/112774-microsoft-teams-use-wi-fi-determine-employee-location.html); [GadgetReview](https://www.gadgetreview.com/microsoft-teams-new-location-feature-not-surveillance)
- Microsoft first said Wi-Fi auto-location would arrive in the first half of 2025, so the rollout came about a year late. Places can also draw on "partner data sources (like occupancy sensors or badge swipe data)". — [Microsoft Teams blog, "Introducing the AI-powered workplace"](https://techcommunity.microsoft.com/blog/microsoftteamsblog/introducing-the-ai-powered-workplace/4296823)
- Microsoft Places licensing moved from per-user to per-space on 1 April 2026. Core finder and booking are now free of Teams Premium. Individual desk booking, auto-release and occupancy reports need a "Teams Shared Space" license, reported at $8.55/month (annual), covering up to 4 desks plus 1 extra space. Third-party and consultant sources; confirm with Microsoft. — [Message Center MC1235124](https://mc.merill.net/message/MC1235124); [Tom Talks blog](https://tomtalks.blog/microsoft-teams-april-2026-licensing-update-microsoft-places-and-advanced-town-hall-and-webinar-features-move-into-teams-core/); [Virto licensing guide](https://www.virtosoftware.com/microsoft-365-guides/microsoft-places-licensing/)
- Google Calendar "working location" (Office / Home / Somewhere else / Unspecified) can be read and written through the Calendar API, generally available since August 2023, on eligible Workspace editions only. Google's suggested uses include updating location from hot-desk bookings and facilities planning. Users can set multiple locations per day. — [Google Workspace Updates, Aug 2023](https://workspaceupdates.googleblog.com/2023/08/calendar-api-working-location-read-write-generally-available.html); [Google Developers Blog](https://developers.googleblog.com/en/use-working-locations-with-the-calendar-api-for-apps-and-workflows/); [TechRadar](https://www.techradar.com/news/google-calendar-will-now-always-tell-your-team-exactly-where-youre-working)

**Demand signal: RTO / hybrid attendance measurement**
- CBRE 2025 Americas Office Occupier Sentiment Survey (184 companies, fielded March–May 2025):
  - 69% of firms measure policy compliance (45% in 2024) and 37% have taken enforcement action (17% in 2024).
  - 85% have communicated an attendance policy, and 72% say they meet their attendance goals.
  - Employers want 3.2 days a week on average; actual attendance is 2.9.
  - Firms with 10K+ staff average 2.5 days and have the weakest enforcement.
  - 26% expect 4–5 days a week.
  - CBRE calls the lack of a policy and enforcement the primary barrier to higher attendance.
  - Sources: [CBRE press release](https://www.cbre.com/press-releases/employees-and-employers-closer-to-being-on-the-same-page-about-in-office-work); [CBRE report page](https://www.cbre.co.uk/insights/reports/2025-americas-office-occupier-sentiment-survey); [CoStar](https://www.costar.com/article/1089891306/more-companies-say-theyre-tracking-office-attendance)
- A CBRE survey of APAC employers found 82% enforce penalties for non-attendance (headline figure). — [EdgeProp](https://www.edgeprop.sg/property-news/stricter-return-office-rules-sweep-apac-82-employers-enforce-penalties-cbre-survey)
- Kastle set a post-pandemic weekly high of 56.3% (week of 8 Dec 2025), with a single-day Tuesday peak of 66.0%. Late-2026 readings sit around 55%. Secondary sources disagree on which week each figure covers. — [Propmodo](https://newsletter.propmodo.com/p/office-attendance-crosses-a-new-post-pandemic-threshold); [GCN, Oct 2026](https://gcn.com/?p=22507); [Kastle barometer](https://www.kastle.com/safety-wellness/getting-america-back-to-work/)
- Placer.ai's Office Index (phone-location foot traffic): office visits in October 2026 were 33.0% below October 2019. June 2026 was a post-pandemic high at about 21% below June 2019, and September 2026 was within 25.5% of 2019. — [Placer.ai Oct 2026](https://www.placer.ai/anchor/articles/october-2026-placer-ai-office-index---recovery-holds-despite-shorter-month); [Placer.ai June 2026](https://www.placer.ai/anchor/articles/june-2026-placer-ai-office-index-a-new-post-pandemic-attendance-high); [Placer.ai Sept 2026](https://www.placer.ai/anchor/articles/september-2026-placer-ai-office-index-san-francisco-leads-the-fall-rebound)

### Inferences
- What buyers mean by "attendance" depends on who is buying. HR and RTO buyers want per-person office days against a policy (Kadence, Officely, deskbird, Dell-style badge reports). Payroll and shift buyers want per-person clock-in/out with late, early and overtime rules (BioTime). Facilities buyers want anonymous counts (Kastle, Places occupancy). Roomlog's anonymous door enter/exit log fits the facilities buyer today and cannot answer the HR question ("did Alice come in 3 days?") without an identity source.
- Roomlog has three realistic ways to offer check-in/check-out:
  - **A. Anonymous attendance:** headcount in/out per door, per hour and per day, and peak occupancy. Low risk, available now from the existing event log.
  - **B. Identity joined from outside, with no face recognition:** a person checks in by QR, Wi-Fi, a badge webhook or a calendar working location, and Roomlog adds the door-crossing time and the time actually present in the room. This brings Roomlog into the Envoy/Kadence category without biometrics, but it raises the problem of matching an anonymous track to a badge event when several people pass at once.
  - **C. Face recognition clock-in:** what CCTV-attendance vendors sell. It raises Roomlog's legal risk (biometrics) and accuracy burden sharply, and contradicts the "no identity" positioning.
- "Coffee badging" is the gap badge data leaves open: a swipe proves arrival, not staying. A camera that measures dwell time (time from the enter event to the exit event at the door) answers exactly that, so it is a differentiator. It is also the most surveillance-like use, and backlash research (section 3) applies.
- Late/early/overtime and shift rules require named identity plus a schedule. These belong after identity exists, or in an HR or time-attendance system Roomlog exports to, not in Roomlog itself.
- Price anchors buyers will compare against: about $2.50–$5 per user per month for hybrid attendance apps, about $5 per bookable resource per month (Envoy), about $8.55 per space per month (Microsoft Shared Space), about $362 per location per month for visitor management, and about $99/month and up for cloud access control (plus hardware).

### Gaps
- No independent accuracy or anti-spoofing data (NIST FRVT, iBeta PAD Level 1/2 certificates) was found for ZKTeco, Hikvision, Dahua or Suprema terminals or for CCTV-attendance products. Every accuracy number is a vendor claim.
- Not researched in depth for lack of time: Brivo, HID Origo/Mobile Access and Verkada Access pricing, and Dahua's face-attendance product line specifically.
- Robin's current list pricing and any native HRIS connector were not confirmed from Robin's own pages.
- Official Microsoft Places licensing (Microsoft's pricing page) was not fetched; figures come from Message Center mirrors and consultants.
- I found no source describing an anonymous (non-identity) camera-based *attendance* product. Anonymous camera products are sold as occupancy and people counting (section 4), not as attendance.

---

## 2. Visitor management: sign-in, host notification, badges, watchlists, evacuation lists, and what a camera system can support

### Takeaway
Visitor management is a mature, per-location-priced category. The table stakes are pre-registration and QR sign-in, host notification (email/SMS/Slack/Teams), badge printing, NDA signing, a live visitor log and an evacuation list. The enterprise tier adds watchlist/denied-party screening, ID scanning, access-control and Wi-Fi provisioning, SCIM, and even facial-recognition auto sign-in (Envoy Enterprise). A camera-only system cannot do identity-based steps (who the visitor is, watchlists, NDAs). It can do the physical-reality checks: a person entered without signing in, the number of people on site doesn't match the log, and a live headcount for evacuation.

### Cited Findings
- Envoy Visitors tiers:
  - **Basic** (free, 100 entries/month): host notifications by email, mobile and unattended; webhooks and "build your own" integrations.
  - **Premium** ($362/location/month) adds QR check-in, self sign-in by QR without an iPad, name-badge printing, SMS host notifications, visitor analytics, scheduled data exports, SAML SSO, directory integrations, registering visitors from the calendar, a virtual front desk and legal-document signing.
  - **Enterprise** adds blocklist scanning, third-party restricted-parties lists, emergency notifications to visitors, SCIM, access-control integration, automatic Wi-Fi credential provisioning, ID scanning (500 scans/year included), and "Facial recognition auto sign-in".
  - Source: [Envoy pricing](https://envoy.com/pricing)
- SwipedOn: a real-time evacuation list with roll call across multiple locations. One review singles out its offline-accessible evacuation list. It notifies hosts by SMS, email, Slack and Microsoft Teams (review sites, not vendor docs). — [Archie, SwipedOn vs Envoy](https://archieapp.co/blog/swipedon-vs-envoy/); [ButterflyMX SwipedOn review](https://butterflymx.com/blog/swipedon-review/)
- SwipedOn's product pages now sit under Sign In Solutions (signinapp.com). — [signinapp.com SwipedOn page](https://signinapp.com/swipedon-homepage)
- Traction Guest is now sold as "Sign In Enterprise". Its features include multi-step approval workflows, watchlist and denied-party screening, region-specific policies, and host notification by email, SMS, Teams and Slack. — [Vizito vs Traction Guest (competitor page)](https://vizito.eu/alternatives/vizito-vs-traction-guest/); [Software Advice, Traction Guest](https://www.softwareadvice.com/visitor-management/traction-guest-profile/); [G2, Traction Guest](https://www.g2.com/products/traction-guest)
- A rival vendor claims SwipedOn has no built-in watchlist screening (treat with caution). — [KyberAccess vs SwipedOn](https://kyber-access.web.app/blog/kyberaccess-vs-swipedon-comparison-2026)
- Verkada Guest: from 8 October 2026, employee check-in is available to all Guest organizations. Visiting employees check in by scanning their existing badge at a designated door reader. Guest visitors are included in Access Control roll-call reports. — [Verkada blog, employee check-in for Guest](https://www.verkada.com/uk/blog/introducing-employee-check-in-for-verkada-guest/); [Verkada roll call GA](https://www.verkada.com/updates/general-release-of-roll-call-reports/)
- **Biometric flag:** Envoy's "Facial recognition auto sign-in" and ID scanning are identity and biometric features at the top tier. They are a legal-risk area (flag only). — [Envoy pricing](https://envoy.com/pricing)

### Inferences
- What Roomlog could support without identity:
  - "Expected vs actual" checks: a door-entry count above the sign-in count over a window means someone entered unregistered (tailgating-style signal, aggregate).
  - A live headcount for the evacuation list, as a cross-check against the visitor log (section 5).
  - Lobby dwell time and queueing at reception.
  - A visitor "zone breach" (an anonymous track entering a marked restricted zone) as an alert. This needs alerts, which Roomlog lacks.
- What it should not attempt: watchlists, ID scanning and visitor identification. These need identity and, in camera form, face recognition, which carries biometric legal risk and contradicts Roomlog's positioning. Integrating with Envoy or Sign In Solutions (webhooks in, counts out) is the realistic route.
- Envoy offering webhooks even on its free tier shows that event-out webhooks are table stakes for any tool in this ecosystem.

### Gaps
- I found no official, current SwipedOn or Sign In Enterprise feature sheets or prices. The claims come from review and competitor sites.
- No vendor was found that offers camera-based tailgating detection tied to visitor sign-in (it likely exists in physical-security video analytics; not researched).

---

## 3. Employee-monitoring / productivity software: metrics, manager use, backlash and "productivity paranoia", and positioning for a camera product

### Takeaway
Bossware measures computer activity: active and idle time, app and website use classed as productive or unproductive, focus and collaboration hours, and optional screenshots or video. It is priced at about $4–$25 per user per month. Microsoft's own data names the dynamic: 85% of leaders struggle to trust that hybrid staff are productive while 87% of employees say they are. APA surveys consistently find monitored workers are more stressed and feel more micromanaged. The privacy-respecting design pattern with credibility is Microsoft Viva's minimum group size and differential privacy for manager views. A camera product that reports per-person phone use and "computer work" sits squarely in bossware territory and should position as aggregate and opt-in to avoid that backlash.

### Cited Findings
- ActivTrak tracks active and idle time, app and website use, and productivity trends. Comparison sites describe a "privacy-forward default": no keystroke-content logging and no video, with screenshots as a paid add-on. — [Worktime, Insightful vs ActivTrak](https://www.worktime.com/blog/employee-monitoring/insightful-vs-activtrak-features-pricing-compared)
- ActivTrak's Personal Insights show 7-day averages of "Screen Time Hrs/Day, Productive Hrs/Day, Focused Hrs/Day and Collaboration Hrs/Day". Focus time means working on one task without interruption or multitasking. — [ActivTrak support article](https://support.activtrak.com/hc/en-us/articles/360058203252); [ActivTrak blog, top 10 reports](https://www.activtrak.com/blog/top-10-reports-for-productivity-insights/)
- A critical review notes ActivTrak tracks mouse and keyboard activity in the active window (competitor review site). — [Jibble ActivTrak review](https://www.jibble.io/reviews/activtrak)
- Insightful tracks active and idle time plus "Productive Passive" time (reading, meetings), and reports workload balance and capacity. It claims "meeting and PTO awareness to reduce false idle data" (vendor claim). — [Insightful vs ActivTrak (Insightful page)](https://source.insightful.io/compare/insightful-activtrak-employee-monitoring)
- Pricing (aggregators, inconsistent): Hubstaff $4.99–$25/user/month (Starter → Enterprise) and Time Doctor $8 / $14 / $20/user/month, with screenshots and video recording in Premium. Teramind is listed at $15 (Starter), $20 (UAM) and $25 (DLP) per user/month, with retention beyond 30 days charged extra. — [Costbench, Hubstaff](https://www.costbench.com/software/time-tracking/hubstaff/); [Capterra, Time Doctor pricing](https://www.capterra.com/p/129984/Time-Doctor/pricing/); [employee-monitoring.net pricing guide, Mar 2026](https://employee-monitoring.net/compare/employee-monitoring-software-pricing-guide)
- Microsoft Work Trend Index (22 Sep 2022, 20,006 knowledge workers in 11 countries): "85% of leaders say that the shift to hybrid work has made it challenging" to have confidence employees are productive, while "The majority of employees (87%) report that they are productive at work". It defines productivity paranoia as "where leaders fear that lost productivity is due to employees not working". **Dated 2022**, but the term is still current. — [Microsoft WorkLab, "Hybrid Work Is Just Work"](https://www.microsoft.com/en-us/worklab/work-trend-index/hybrid-work-is-just-work)
- APA 2023 Work in America (2,515 employed adults, 17–27 April 2023): 51% know their employer monitors them. Monitored vs unmonitored workers:
  - typically tense or stressed: 56% vs about 40%
  - work harms their mental health: 45% vs 29%
  - feel micromanaged: 51% vs 33%
  - emotionally exhausted in the past month: 39% vs 22%
  - Sources: [APA 2023 Work in America, AI & monitoring](https://www.apa.org/pubs/reports/work-in-america/2023-work-america-ai-monitoring); [APA press release](https://www.apa.org/news/press/releases/2023/09/artificial-intelligence-poor-mental-health)
- Other APA years show the same direction with different numbers: 2022, 60% vs 35% tense/stressed; 2024 survey (reported in APA Monitor), 51% vs 38%. — [APA 2022 infographic](https://www.apa.org/pubs/reports/work-well-being/2022-infographics/impacts-monitoring-technology-stress); [APA Monitor, Nov–Dec 2026, "hidden costs of workplace surveillance"](https://www.apa.org/monitor/2026/11-12/hidden-costs-workplace-surveillance)
- Vendor and blog-sourced statistics (lower reliability; repeated across sites with varying numbers):
  - A February 2025 ExpressVPN survey of 1,500 employers found 74% use online tracking tools.
  - 77% of employees would worry less if told in advance what is collected.
  - Toggl's 2025 index found 72% of employees say monitoring does not improve, or reduces, productivity.
  - Owl Labs 2025 found 85% think monitoring should be disclosed.
  - Sources: [Worktime, monitoring statistics 2026](https://www.worktime.com/blog/statistics/employee-monitoring-statistics-data); [Toggl blog](https://toggl.com/blog/employee-surveillance)
- The Chartered Management Institute is cited as finding about one third of UK employers use "bossware". — [Wikipedia, Employee monitoring](https://en.wikipedia.org/wiki/Employee_monitoring)
- Microsoft Viva Insights privacy design:
  - The minimum group size defaults to 5 and cannot be set lower. It applies to manager and leader organization insights, Power BI templates and group comparisons.
  - Below the threshold, charts show no data.
  - Results are also protected with differential privacy and masked distributions, and users can opt out under Settings > Privacy.
  - Sources: [Microsoft Learn, Viva Insights privacy settings](https://learn.microsoft.com/en-us/viva/insights/advanced/setup-maint/privacy-settings); [Microsoft Learn, privacy considerations](https://learn.microsoft.com/en-us/viva/insights/privacy/privacy-considerations)
- The Copilot Dashboard's aggregated-metrics threshold default was changed from 25 to 10 (Message Center notice, since expired). — [MC788977](https://mc.merill.net/message/MC788977)
- AI-based monitoring is expanding (December 2025 trade feature on how AI changes worker surveillance). — [FM Magazine, Dec 2025](https://www.fm-magazine.com/issues/2025/dec/how-ai-is-changing-the-way-companies-watch-workers/)

### Inferences
- Roomlog's activity labels map onto bossware metrics: "computer work" ≈ active time, "sitting with no computer work" ≈ idle, "phone use/calls" ≈ unproductive time or collaboration. Per-person daily totals would make Roomlog a physical-world ActivTrak. That raises the expected backlash, because a camera is more intimate than a screen agent, and APA data shows monitoring correlates with stress and a sense of being micromanaged.
- A defensible positioning, all derived from patterns in the cited products:
  - space and team-level analytics by default
  - a minimum-group-size rule for any breakdown (copy Viva's 5-person floor)
  - no per-person productivity score
  - "no video by default" stated the way ActivTrak markets "no keystrokes, no video"
  - disclosure tooling (employee notice, a visible on-premises indicator), since surveys show disclosure reduces concern
- Since Roomlog's IDs are anonymous and only last within one video, it is structurally closer to Viva-style aggregate insight than to Hubstaff-style individual tracking. That is a selling point if kept and a liability if per-person identity is bolted on.
- Phone-call and phone-use detection is the most sensitive Roomlog signal. In buyer terms it is the camera equivalent of screenshots: an opt-in, clearly bounded add-on, not a default dashboard metric.

### Gaps
- No primary source was verified for the ExpressVPN, Toggl or Owl Labs 2025 statistics; they are quoted from secondary blogs.
- I found no published survey of employee attitudes specifically toward *camera-based* activity analytics (as opposed to software monitoring). This is an important gap for Roomlog.
- Teramind, Hubstaff and Time Doctor official pricing pages were not fetched; aggregator prices conflict.

---

## 4. Integrations that make these tools stick: HRIS/payroll, calendars and room auto-release, Slack/Teams, SSO/SCIM, BMS/HVAC, access control, data warehouses, webhooks/APIs

### Takeaway
Across vendors, the integration stack buyers expect is:
1. Identity: SAML SSO plus SCIM from Okta or Entra ID.
2. Directory and HRIS sync, so rosters and leave stay current.
3. Calendars: Google working location, and Outlook/Places room booking with no-show auto-release.
4. Chat alerts in Slack and Teams.
5. Access-control and Wi-Fi signals as presence sources.
6. Webhooks and a REST API for everything else.

Occupancy-sensor vendors add BMS/HVAC (BACnet/Modbus), BI tools (Power BI/Tableau) and warehouses (Snowflake). The most direct way into Microsoft-centric offices is a documented path for third-party people-count devices to feed Microsoft Places auto-release and occupancy analytics.

### Cited Findings

**SSO / SCIM / directory**
- Okta lists an Envoy SCIM 2.0 integration that syncs users and fields into Envoy's employee directory. — [Okta, Envoy SCIM 2.0](https://www.okta.com/integrations/envoy-scim-2-0/)
- Envoy includes SAML SSO and directory integrations in Premium and SCIM only in Enterprise, a common pattern that puts SCIM on the top tier. — [Envoy pricing](https://envoy.com/pricing)
- Kisi supports SAML and SCIM 2.0 with Entra ID, JumpCloud, Okta and OneLogin. — [Kisi docs](https://docs.kisi.io/references/plans_and_features/feature_matrix)
- Kadence lists Okta SSO, JumpCloud, BambooHR and other HRIS, badge systems, Teams and Slack, and SOC 2. — [Kadence for HR](https://kadence.co/hr-professionals/)

**HRIS / payroll**
- Kadence's HRIS sync "keeps the roster current and cancels bookings on leave". — [Kadence for HR](https://kadence.co/hr-professionals/)
- Envoy Response uses "HRIS-synced home addresses" for remote-employee safety. — [Envoy pricing](https://envoy.com/pricing)
- Officely and Robin integrations are reported by a competitor's comparison. Officely: HR systems and calendars (BambooHR, Workday reported). Robin: Microsoft 365, Teams, Google Workspace, Slack and an API. — [Elia, Officely vs Robin](https://www.elia.io/blog/officely-vs-robin)
- Time-attendance terminals reach payroll through report exports (CSV/XLS) and third-party connectors (ERPNext, ClockIt). — [BioTime 8.5 datasheet](https://zahabi.net/wp-content/uploads/2024/02/BioTime-8.5-Datasheet.pdf); [Frappe forum](https://discuss.frappe.io/t/zkteco-zkbio-biotime-integration-with-erpnext/155874); [ClockIt](https://get.clockit.io/features/integrations/zkteko)

**Calendars, room no-shows and auto-release**
- Microsoft Places auto-release and advanced occupancy analytics need a Teams Shared Space license per room and a presence signal from the room; the booking is released if no one is detected for a set period. Eligible signal sources:
  - dedicated IoT occupancy sensors
  - Teams Rooms hardware with people counting enabled
  - **third-party devices registered via the workplace sensor device API**
  - Third-party devices must be registered in Entra, have Microsoft Graph permissions, and push telemetry to the workplace sensor endpoint. The camera's own auto-framing person detection "stays inside the codec" and does not feed Graph.
  - Source: [AVIXA, Microsoft Places licensing change](https://www.avixa.org/explore/articles/microsoft-places-licensing-change)
- Places room analytics accepts occupancy and people-count sensor data (plus Teams Call Record Summaries), uploaded with PowerShell cmdlets or Microsoft Graph APIs. This is a mirror of the Microsoft Learn "room analytics" page. — [Places room analytics (Microsoft Learn mirror)](https://dotnet.territoriali.olinfo.it/en-us/microsoft-365/places/room-analytics)
- Teams Rooms people count needs Cloud IntelliFrame or a camera that sends people count via the Accessory Signaling Protocol. It is on by default, and admins can disable it with `EnableRoomPeopleCount`. — [Message Center MC814587](https://mc.merill.net/message/MC814587)
- **Dated (2020):** Crestron occupancy-based automation does a final occupancy check at 15 minutes and declines no-show meetings. — [Crestron blog](https://crestron.com/News/Blog/May-2020/Microsoft-Teams-Room-System-with-Occupancy-based-A)
- Envoy Reservations includes "auto-release for missed check-ins". — [Envoy pricing](https://envoy.com/pricing)
- The Google Calendar working-location API is read/write, so third-party tools can set "Office" from desk bookings or other signals. — [Google Workspace Updates](https://workspaceupdates.googleblog.com/2023/08/calendar-api-working-location-read-write-generally-available.html); [Google Developers Blog](https://developers.googleblog.com/en/use-working-locations-with-the-calendar-api-for-apps-and-workflows/)

**Slack / Teams / alerts**
- Envoy Response sends alerts by SMS, email, Microsoft Teams, Slack, push and digital signage. Visitors sends host notifications by email, mobile and SMS. — [Envoy pricing](https://envoy.com/pricing)
- SwipedOn and Sign In Enterprise notify hosts in Slack and Teams. — [Archie, SwipedOn vs Envoy](https://archieapp.co/blog/swipedon-vs-envoy/)

**Access control and network as presence sources**
- Envoy auto check-in uses Wi-Fi and network integrations (Cisco Meraki, Aruba). — [Envoy blog](https://envoy.com/workplace-compliance-security-safety/envoy-most-loved-integrations)
- Places can ingest badge-swipe and occupancy-sensor data from partners. — [Microsoft Teams blog](https://techcommunity.microsoft.com/blog/microsoftteamsblog/introducing-the-ai-powered-workplace/4296823)
- Envoy Visitors Enterprise "Integrate[s] with your access control provider". — [Envoy pricing](https://envoy.com/pricing)

**BMS / HVAC / BI / data warehouse (occupancy-sensor vendors as the analogue for anonymous camera data)**
- Butlr, a thermal sensor vendor whose claims come from its own blog, says it feeds IWMS, BMS, HVAC, CMMS, energy software and BI tools (Tableau, Power BI) through REST APIs and event-driven webhooks. It cites BACnet/Modbus for BMS and Snowflake for warehouse landing. — [Butlr, smart building integration 2025](https://www.butlr.com/articles/smart-building-integration-privacy-first-occupancy-sensing-2025)
- The Kode Labs smart-building platform has documented occupancy integrations for Butlr and VergeSense, showing that BMS/OT platforms pull occupancy from sensor vendors. — [Kode Labs, Butlr integration](https://docs.kodelabs.com/products/integrations/occupancy/butlr.md); [Kode Labs, VergeSense integration](https://docs.kodelabs.com/products/integrations/occupancy/vergeSense.md)
- VergeSense claims native integrations with room-booking platforms (vendor comparison page). — [VergeSense vs Butlr](https://www.vergesense.com/resources/compare/vergesense-vs-butlr)
- A competitor claims Density restricts raw-data access to premium tiers (unverified). — [Butlr vs Density (Butlr page)](https://www.butlr.com/blog/butlr-vs-density)
- PointGrab argues for an "application-agnostic occupancy data layer" with cloud REST APIs, against vendor lock-in. — [PointGrab](https://pointgrab.com/?p=2138)

**Webhooks / API**
- Envoy offers "Webhooks and 'build your own' integrations" on every Visitors tier, including the free one. — [Envoy pricing](https://envoy.com/pricing)
- Kisi lists webhooks, including through Zapier. — [Kisi docs](https://docs.kisi.io/references/plans_and_features/feature_matrix)

### Inferences
- Roomlog's integrations in order of value per unit of effort, given that it has no identity and runs locally:
  1. **Outbound webhooks plus CSV/JSON export** of door events and room occupancy. This is table stakes; Envoy gives it away free.
  2. **Slack/Teams messages** for simple alerts (room over capacity, someone still inside after hours, an evacuation headcount).
  3. **Room-presence feed into Microsoft Places** (workplace sensor API / Graph) and Google Calendar. The documented path for third-party people-count devices to drive auto-release is the cleanest "stickiness" hook into Microsoft shops. A local camera that counts people in a meeting room is exactly the device type Places expects.
  4. **BMS/HVAC** through MQTT/BACnet or a REST pull, following the Butlr model.
  5. **BI/warehouse**: a Power BI-friendly REST endpoint or scheduled export, then Snowflake/BigQuery later.
  6. **SSO/SCIM** for dashboard accounts once Roomlog has multi-user accounts. Vendors gate SCIM to enterprise tiers, so it is not an early need.
  7. **HRIS/payroll** only after an identity model exists (option B in section 1). Without names there is nothing to sync.
- Because Roomlog runs locally (privacy selling point), every integration means data leaving the box. A per-integration data-minimisation statement ("only counts per room per minute leave the device") will be expected by privacy-conscious buyers and matches how Butlr and Microsoft market anonymous occupancy.
- Taking access-control webhooks in (Kisi/Verkada/Brivo door-unlock events) and matching them to camera door crossings is the plausible route to named check-in without face recognition. It doubles as tailgating detection (two bodies, one badge).

### Gaps
- I did not find primary documentation for the Microsoft Places "workplace sensor device API" (field names, auth, rate limits). The AVIXA article and the Learn mirror describe it. Microsoft Learn should be fetched before building against it.
- No vendor in scope was confirmed to offer native BigQuery, Snowflake or Tableau connectors for attendance data, apart from Butlr's Snowflake mention. Envoy-to-Snowflake was not found.
- No primary evidence on which integrations most drive renewal or "stickiness" (for example, vendor churn data). The ranking above is inferred from how vendors tier their features.
- ADP and Personio connectors for workplace apps were not confirmed from primary sources.

---

## 5. Evacuation / emergency mustering and safety: headcount by zone, who is still inside, and how vendors provide it

### Takeaway
Vendors offer mustering in two ways (per IPVM): **area tracking**, a roster of who badged into an area and not out, and **check-in at muster points**, where people scan a badge or tap an app at an evacuation point. Verkada (roll-call reports, GA February 2025), Envoy (Response, $2/user/month, with "verified on-site occupancy data" and roll call) and visitor systems (SwipedOn's evacuation list) all build the roster from identity sources: badge, app or visitor sign-in. None of the sources found offers camera-verified anonymous "bodies still inside per zone". Roomlog could offer that as a cross-check, provided it states its limits.

### Cited Findings
- Verkada roll-call reports became generally available to all Access Control customers in February 2025. Admins pick entrance doors, exit doors/muster points and the people to include. The report tracks "who is inside a defined area and whether they are marked safe or missing during an emergency". Visitors are included through Verkada Guest. — [Verkada update, roll call GA](https://www.verkada.com/updates/general-release-of-roll-call-reports/)
- Verkada says its badge readers double as muster stations, accepting keycards, fobs, Bluetooth, and NFC (Apple Wallet and Android). Muster reports list all users currently in an area and can be triggered and shared "in one tap" from Command on web or mobile. — [Verkada Roll Call solution page](https://www.verkada.com/uk/solutions/roll-call/); [Verkada emergency preparedness](https://www.verkada.com/solutions/emergency-preparedness/)
- IPVM describes two mustering methods, area tracking (an occupant roster) and check-in at an evacuation point, and warns that "approaches and availability vary greatly" across access-control software. — [IPVM mustering tutorial](https://ipvm.com/reports/1918)
- Envoy Response ($2/user/month) offers threat intelligence and incident management: multi-channel alerts by SMS, email, Teams, Slack, push and Screens signage. Accountability features include "Verified on-site occupancy data", access-control integrations, mustering (roll call), audit-ready incident reports and in-app messaging. Visitors Enterprise adds emergency notifications to visitors. — [Envoy pricing](https://envoy.com/pricing)
- SwipedOn provides a real-time on-site list with evacuation roll call across locations; one review highlights offline access to the evacuation list. — [Archie, SwipedOn vs Envoy](https://archieapp.co/blog/swipedon-vs-envoy/); [ButterflyMX review](https://butterflymx.com/blog/swipedon-review/)

### Inferences
- Roomlog's door enter/exit log already implies a live count per zone (entries minus exits per marked door or room). That is the anonymous half of mustering: "4 people still in Zone B, last seen at the east door". It complements, and does not replace, a named roll call from badges or visitor sign-in. The useful product is a "count vs roster mismatch" view: badge roster says 37 inside, cameras count 41, so 4 are unbadged or are visitors.
- Credibility requirements a buyer will ask about:
  - count drift over the day (missed exits)
  - camera coverage gaps, especially stairwells and toilets, which should not be filmed
  - behaviour during power or network loss, since a local box needs a UPS and an offline view, as SwipedOn's offline list shows buyers value
  - an evacuation list that needs no login under stress
- Emergency features need alerts (push to Slack/Teams/SMS), which Roomlog lacks. Mustering is a strong reason to build an alerting layer early, and it is a safety use that employees generally accept more than productivity tracking. (Not directly sourced; it follows from section 3's backlash findings being specific to productivity monitoring.)
- **Legal/safety flag:** life-safety claims ("we know who is inside") invite liability if counts are wrong. Position as "supplementary headcount", never as the official muster record. A legal researcher should confirm.

### Gaps
- I could not fetch Verkada's help-center documentation on how roll call handles people who exit without badging (tailgating out). Verkada's claims are marketing-page level only.
- No published accuracy data was found for badge-based mustering, nor any camera-based mustering product or study.
- I did not research fire-code or regulatory requirements for muster records (for example OSHA or UK fire-safety rules) because they are out of scope here.
