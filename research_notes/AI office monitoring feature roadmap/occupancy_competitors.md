# Occupancy and workplace-analytics competitor landscape (for Roomlog, a local camera-based office activity monitor)

Research date: 2026-11-15. Every claim below has a URL. "Vendor claim" means the company says it about itself. "Competitor claim" means a rival says it, so it is self-interested. "Independent" means a third party with no product to sell (analyst, government test, trade press). Most material in this market is vendor-published. Independent accuracy tests and user reviews are rare (see Q4).

## Q1. What do the leading vendors offer? (sensing, metrics, accuracy, privacy, integrations, dashboards, enterprise features, deployment, pricing)

### Takeaway
The market splits into five sensing camps: radar (Density), thermal (Butlr, Kontakt.io), on-device camera/optical (VergeSense, XY Sense, PointGrab, Xovis), PIR/heat or beam devices (Freespace, Haltian, Disruptive Technologies), and sensorless or signal-based (Basking on Wi-Fi/badge/booking data, Occuspace on BLE/Wi-Fi signal scanning, Cisco Spaces, Verkada cameras). Almost all of them sell anonymous occupancy counts and utilisation analytics, back them with SOC 2 or ISO 27001, and price by quote. The few that publish prices land around $0.12–$0.99 per sq ft per year, or $2.50–$15 per space per month plus about $279–$299 per sensor. Installation can cost more than the hardware.

### Cited Findings

**Density (US; 60 GHz radar; Waffle, Open Area, Entry sensors; Atlas analytics)**
- Positions 3D radar as "the highest accuracy and … highest-performing, non-camera sensing technology". Its comparison table claims under 1 s refresh, "High" accuracy, no PII and maintenance-free (powered) operation. It rates Butlr (thermal) "Low" accuracy ("laptops may be counted as people"), VergeSense (camera) "Medium" with "Captures PII", Cisco Spaces (Wi-Fi/camera) "Low" ("phone, laptop and smartwatch may be counted as three people", positional accuracy within 5 m), and R-Zero (PIR plus thermal/RGB) "Medium". It also says battery competitors deliver "as little as 1/4 of the marketed battery life in busy areas". Cost key: $ under $150 per sensor, $$ $150–$499, $$$ $500–$1,000+. All competitor claims. Page © 2025, no date given. [Density competitors page](https://density.io/competitors)
- Accuracy is published as metrics with stated tolerances rather than one "99%" figure (vendor claim, updated 27 Aug 2025):
  - **Waffle** (room/booth sensor): 99% on "occupied vs available". Reports a "Capped Count" of 0/1/2/3+ because crowded rooms undercount (point-cloud merging and occlusion).
  - **Open Area**: at least 90% "Time Within Tolerance". Tolerance is 0 for 1–3 people, ±1 for 4–7, ±2 for 8+.
  - **Entry**: on more than 90% of spaces on all days, drift stays under 5%.
  - Validated against "thousands of hours of annotated footage" from real environments. No independent audit is cited. [Density, "The truth behind 99% accurate occupancy sensors"](https://density.io/resources/the-truth-behind-99-accurate-occupancy-sensors)
- Open Area Long Range covers 1,000 sq ft per sensor. [Density Open Area LR](https://density.io/open-area-lr); [Density webinar](https://density.io/resources/webinar-meet-open-area-long-range)
- The self-installable Waffle launched in October 2024 for real-time people counts. [BusinessWire, Oct 2024](https://www.businesswire.com/news/home/20241014409432/en/Density-Unveils-Self-Installable-Sensor-for-Real-Time-People-Count)
- **Current published pricing (Waffle):** hardware $279 per unit. Software is $8 per month for rooms and phone booths, $2.50 per month for desks (both billed annually), or $15 per month for "All Spaces" billed monthly. It "includes all our applications and API". Open Area and Entry prices are not published. [Density pricing](https://density.io/pricing)
  - Conflict: a Butlr blog (dated 12 Nov 2026) says Density "sensors start at $149 per unit". It quotes the same $8 and $2.50 software rates. [Butlr blog](https://www.butlr.com/blog/best-occupancy-sensors-for-workplace)
- **Enterprise pricing (dated, customer-specific quote, valid to 15 Oct 2024):**
  - Software: Open Area $0.99 per sq ft per year; Entry $350 per unit per year. Includes Atlas, Live, API and enterprise support, up to 50 Atlas seats and 100 displays.
  - Hardware: $299 per unit.
  - Services: deployment $70 per unit (includes a LIDAR site survey); advisory $250 per hour.
  - Installation: about $2,200 per unit through third parties, against $350 (non-union) or $450 (union) per unit for Density-managed installs.
  - Terms: 3-year standard; 5-year term earns 5% off software.
  - [Density "Uber Pricing – 2024"](https://density.io/pricing/cab2024)
- **Older pricing models (dated):** Density moved to square-footage "Coverage Pricing" in 2023 ([BusinessWire, May 2023](https://www.businesswire.com/news/home/20230510005712/en)). The 2020 launch price was $399 per sensor plus $199 per sensor per year (VentureBeat via search summary: [VentureBeat](https://venturebeat.com/ai/densitys-open-area-tool-uses-ai-and-infrared-to-track-physical-workspace-usage/)).
- **Atlas 2.0 features:** heatmaps, "observations", reporting, and API-key management for developers. [Density Atlas 2.0](https://density.io/resources/atlas-heatmaps-observations-reporting)
- I found no source confirming native Slack/Teams alerts or webhooks for Density (search result, see Gaps). Butlr's comparison says Density's "integrations are not a core focus" (competitor claim). [Butlr blog](https://www.butlr.com/blog/best-occupancy-sensors-for-workplace)

**Butlr (US; thermal "Heatic" sensors; API-first)**
- Thermal body-heat sensing, "heat patterns, not images". Claims 95% accuracy, real-time headcounts, coordinates, dwell time and movement. Pricing is custom. Vendor claim. [Butlr blog, 12 Nov 2026](https://www.butlr.com/blog/best-occupancy-sensors-for-workplace)
- **Heatic 1.0 datasheet:** traffic-mode and presence-mode accuracy about 90–95%. Traffic mode is conditional (for example, at least 50 people a day). The same document elsewhere says above 95%, so it is internally inconsistent. Battery is a D-cell Li-SOCl2. [Butlr datasheet on Microsoft CMS](https://query.prod.cms.rt.microsoft.com/cms/api/am/binary/RW1bRI9)
- **Known error conditions (vendor accuracy guide):** works best at 18–29 °C ambient. Errors come from people closer than 60 cm, large occluding objects and weak connectivity. [Butlr accuracy guide](https://support.butlr.io/hc/en-us/articles/38063486037901-Accuracy-Evaluation-Guide-Traffic-Sensors)
- **Hardware line:** Heatic 2+ (wireless, multi-year battery) launched in December 2024 ([Butlr news](https://www.butlr.com/news/butlr-lauches-heatic-2-sensor-the-latest-thermal-occupancy-sensor-with-multi-year-battery-life); [Newswire](https://www.newswire.com/news/butlr-launches-heatic-2-sensor-smart-building-technology-for-original-22484559)). It won Fast Company's 2025 Innovation by Design award, and a Heatic 2 wired version was announced too ([Butlr news](https://butlr.com/news)).
- **Integrations and security:** "plug-and-play integrations" with workplace and building platforms, plus APIs and webhooks ([Butlr platform/API](https://www.butlr.com/platform/api); [Butlr support](https://support.butlr.io/hc/en-us/articles/46202871860877-Supported-Products-Applications)). A SOC 2 Type II certificate is available on request ([Butlr privacy](https://www.butlr.com/privacy)).
- **Price:** a competitor says Butlr's earlier UK G-Cloud price was about £133–£209 per sensor per year (secondhand and dated). [Crowd Connected](https://www.crowdconnected.com/compare/butlr-alternative/)
- Butlr markets itself to EU/German buyers as "non-camera = fewer works-council and DPIA hurdles" (vendor claim). [Butlr Germany guide](https://www.butlr.com/articles/2026-office-occupancy-sensors-germany-butlr-privacy-first-guide-3694477e)

**VergeSense (US; on-sensor camera/optical area sensors plus Wi-Fi, badge and booking fusion; "occupancy intelligence")**
- **Infinity Area Sensor (27 Mar 2025):** wireless with a 10-year battery claim, "carbon footprint up to 25x lower", up to 1,000 sq ft per sensor and 95% people-detection accuracy. No gateways or cabling, TLS 1.2, "GDPR compliant", "SOC 2 certified", and "all the intelligence runs at the sensor level". Vendor claims. [BusinessWire](https://www.businesswire.com/news/home/20250327026791/en); [VergeSense Infinity page](https://vergesense.com/occupancy-intelligence/infinity-area-sensor); [CXM World](https://cxm.world/customer-experience/vergesense-unveils-infinity-an-ai-powered-sensor-that-tracks-every-inch-of-your-office/)
- VergeSense's privacy brief claims SOC 2 Type II and ISO 27001 certification and GDPR compliance. [VergeSense privacy and security brief](https://www.vergesense.com/product/privacy-and-security-brief)
- **From its own comparison page (vendor claims):**
  - Detects people and also "passive occupancy" (bags, laptops, monitors).
  - Fuses Wi-Fi (Juniper Mist, Cisco Meraki), badge, booking and video-conferencing usage data.
  - A "Large Spatial Model" trained on 250M+ sq ft of measured data.
  - A conversational "Workplace Assistant".
  - "Predictive Planning" for unmeasured sites.
  - The "Occupancy Intelligence Index" benchmark, now in its 9th edition.
  - 50+ native integrations.
  - Install takes about 15 minutes per sensor with a magnetic mount.
  - 210+ enterprise customers, 50+ countries, 1,400+ sites.
  - [VergeSense vs XY Sense](https://www.vergesense.com/resources/compare/vergesense-vs-xy-sense)
- **Pricing model:** quote-based. It combines hardware and a platform subscription, and a Wi-Fi-only deployment is "only a software subscription fee". "Pricing will vary based on the data sources … along with the amount of space". [VergeSense packages](https://www.vergesense.com/packages) An aggregator lists a $200 per-sensor redeployment fee ([FitGap](https://us.fitgap.com/products/018865/vergesense)).
- Offers "strategic advisory services" (consulting-led studies). [VergeSense advisory](https://vergesense.com/solutions/strategic-advisory-services)

**XY Sense (Australia; ceiling camera converted to XY coordinates on-sensor; PoE "Area Pro")**
- Snowflake's customer story describes it as "a camera-based sensor that will take images and turn it into x, y coordinates". Data is synthesised in Snowflake, and dashboard load time fell from 5 min to 5 s. [Snowflake customer video](https://www.snowflake.com/en/customers/all-customers/video/xy-sense/)
- **Accuracy claims:**
  - Precision above 98.5% across 1,022 sq ft (2023 press release; vendor claim, dated). [Silicon UK press release](https://www.silicon.co.uk/press-release/xy-sense-announces-new-proprietary-detection-algorithm-with-market-leading-accuracy)
  - 99% accuracy, 0.5 ft precision, 2 s updates and up to 3,000 sq ft per Area Pro, all as quoted by competitor VergeSense, which calls the area "a theoretical maximum".
  - Senselink PoE daisy-chain with "80% less cabling".
  - "Workplace Utilization Index" benchmark.
  - VergeSense says XY Sense has about $18M funding, an APAC/EMEA focus and a "narrower integration ecosystem" (competitor claims).
  - [VergeSense vs XY Sense](https://www.vergesense.com/resources/compare/vergesense-vs-xy-sense)
- Older solution brief (2021, dated): coverage of 95 sqm / 1,022 sq ft / 20 desks per sensor, positional accuracy under 1 ft, about 2 s update. [Anders+Kern XY Sense brief 2021](https://anders-kern.evance.me/portal/web/381/content/pdf/xy-sense/A_K_XY_Sense_-_Solution_Brief_2021.pdf)
- No public price ("custom pricing available upon request"). [Butlr vs XY Sense](https://www.butlr.com/blog/butlr-vs-xy-sense)

**PointGrab (Israel; CogniPoint optical edge-AI sensor)**
- Image sensor with on-chip AI, "95%+ accuracy", one-minute data interval, wired and wireless versions, and "privacy-by-design" anonymised output pitched for GDPR offices. Vendor claims. [PointGrab technology](https://www.pointgrab.com/technology); [PointGrab occupancy sensor guide](https://pointgrab.com/occupancy-sensors-guide/)
- Sold through Siemens with 3-year and 5-year licence and warranty bundles, prices not shown. [Siemens 3-yr](https://www.siemens.com/en-us/products/pointgrab-s-cognipoint-sensor-3-year-license-warranty/); [Siemens 5-yr](https://www.siemens.com/en-us/products/pointgrab-s-cognipoint-sensor-5-year-license-warranty/)
- Partnered with Xyte (Mar 2025) for AV and equipment occupancy data. [Xyte newsroom](https://xyte.io/newsroom/xyte-and-pointgrab-collaborate-to-enhance-av-system-efficiency-with-real-time-occupancy-data)
- CogniPoint 2 Flex (Feb 2026): battery-powered edge-AI sensor, which PointGrab calls "the industry's first enterprise Thread sensing solution", with magnetic or adhesive mount. [Alif Semiconductor](https://alifsemi.com/pointgrab-and-alif-cognipoint-2-flex-shows-how-edge-ai-can-make-workplace-intelligence-as-agile-as-the-office-itself/)

**Xovis (Switzerland; 3D stereo-vision people counters, mainly retail and airports, used in workplace platforms)**
- Processes on the device and sends only metadata, "no video stream", with "four privacy levels". There is an optional on-sensor gender-estimation extension. Partner claims. [Bumbee Labs (Xovis partner)](https://bumbeelabs.com/solutions/xovis-people-counting-analytics/)
- Two CMOS sensors are compiled into a stereo image on the device, and processed images are not stored. [Spacewell KB](https://spacewell.atlassian.net/wiki/x/GoBdMw)
- Accuracy claimed at "99%" or ">99%" by resellers ([Manx Tech Group](https://www.manxtechgroup.com/?p=9674)). AdvaNova puts modern 3D counters at "95–98%+" when properly installed ([AdvaNova](https://advanova.co.uk/?p=9412)). The PC3 mounts up to 20 m high ([Vemco guide](https://intercom.help/vemco/en/articles/14664056)).
- In Spacewell's workplace platform, Xovis is used for footfall, and counters reset at midnight. [Spacewell KB](https://spacewell.atlassian.net/wiki/x/EQBiMw)

**Disruptive Technologies (Norway; tiny under-desk sensors)**
- The desk occupancy sensor combines temperature readings with cloud ML. It detects occupancy 5–10 min after arrival and reports only occupied or unoccupied.
  - Battery: up to 9 years, not replaceable.
  - Radio: SecureDataShot at 868 MHz (EU) / 915 MHz (US), IP68.
  - Fixed 5-min heartbeat.
  - [DT desk occupancy sensor](https://www.disruptive-technologies.com/sensors/desk-occupancy-sensor); [DT datasheet](https://support.disruptive-technologies.com/hc/article_attachments/8999609554588)
- **Prices:** a reseller lists it at €71.34 ex VAT including a 1-year cloud subscription (single data point) ([Industry-Electronics](https://industry-electronics.com/disruptive-technologies/102553-902553-sensor-presence-desk-occupancy-printview-2113422.htm)). DT's starter kit is $999 / €899 / £799 for 10 sensor credits ([DT starter kit](https://www.disruptive-technologies.com/starter-kit)).
- Integrated into Planon's "Quickstart for desk occupancy insights" (IWMS channel). [Planon](https://planonsoftware.com/us/resources/demos/planon-quickstart-for-desk-occupancy-insights); [IoT For All](https://www.iotforall.com/news/planons-desk-occupancy-insights)

**Kontakt.io (US/Poland; BLE RTLS plus thermal-camera room sensors; strong healthcare pivot)**
- **Measures:** room, floor and desk occupancy via "thermal camera based occupancy monitoring", plus BLE asset tracking and staff safety.
- **Security:** "100% data security with SOC 2 certification", with SOC 2 and HIPAA badges.
- **Commercial model:** sold "as a service" on 3–5-year contracts, with one per-room price covering hardware, software, hosting, support, maintenance and warranty. No dollar figures are published.
- [Kontakt.io workspace](https://kontakt.io/solutions/workspace/)
- Gartner Peer Insights: subscription plans "vary by features, device counts, and usage needs"; enterprise pricing may be customised. [Gartner Peer Insights](https://external.pi.gpi.aws.gartner.com/reviews/product/kontakt-io)
- The Portal Beam room-level sensor is sold through Cisco Spaces with three years of Kio Cloud access. [Cisco Spaces store](https://spaces.cisco.com/store/product/portal-beam-room-level-sensor/)

**Freespace (UK; PIR "ONE" sensor plus thermal; workplace platform)**
- **ONE sensor:** passive infrared, 90° coverage, battery or wired, peel-and-stick. Covers desks, phone booths, focus rooms, meeting rooms and collaboration spaces.
- **Privacy positioning:** "non-optical … no camera and … no ability to record".
- [Freespace ONE one-pager](https://info.afreespace.com/hubfs/asset/one-pager/ONE%20Sensor%20One%20Pager.pdf); [Freespace sensor FAQ](https://www.afreespace.com/faqs/what-types-of-sensors-do-freespace-provide/); [Freespace on optical vs non-optical](https://afreespace.com/news/making-sense-of-privacy-optical-vs-non-optical-sensors-at-work)
- ISO/IEC 27001:2022 certified after an independent audit by Pyramid Certifications. [Freespace ISO news](https://www.afreespace.com/news/freespace-achieves-iso-iec-270012022-certification/)
- Integrates occupancy and air-quality data into a public-sector client's BMS. [Freespace BMS case](https://www.afreespace.com/case-studies/integrating-occupancy-and-air-quality-data-into-bms-system-at-a-major-public-sector-client/)
- Publishes "why sensors outperform badge data" as a sales argument. [Freespace case](https://www.afreespace.com/case-studies/why-sensors-outperform-badge-data-across-a-right-size-right-design-strategy/)

**Haltian (Finland; Thingsee IoT sensors plus the Empathic Building digital-twin UI)**
- **Thingsee PRESENCE:** body-heat motion detection, BLE 2.4 GHz, maximum 34 movements per minute. [Haltian PRESENCE manual](https://manuals.online/haltian/accessories/thingsee-presence/manual/1jibj)
- **Thingsee COUNT:** directional beam-based people counter. Haltian contrasts it as "GDPR compliant … unlike camera or AI based people counting". [Haltian COUNT](https://haltian.com/product/thingsee-count-people-counter/)
- **Empathic Building:** a digital twin showing desk and room occupancy and usage rates. [Haltian office space utilization](https://haltian.com/solutions/office-space-utilization/)
- **Listed price conflicts:** €4.99 per month per desk ([Slashdot](https://slashdot.org/software/p/Haltian-Empathic-Building/)) against €4.99 per feature per year ([SoftwareFinder](https://softwarefinder.com/facility-management-software/haltian-empathic-building)). Neither is an official Haltian price.

**Occuspace (US; BLE/Wi-Fi signal scanning, strong in higher education)**
- Devices passively scan BLE and Wi-Fi signals and their RSSI, never connecting to them. MAC addresses are hashed with a daily-changing salt and truncated on the device.
- **Claims:** "95% accuracy in any space" (90% when people carry multiple devices), GDPR compliance, regular third-party pentests, and regular accuracy reports for customers. Customer hand counts are used as the truth set.
- **Install:** plug-in or PoE. Density guidance is inconsistent: 1 per 2,500–5,000 sq ft in one answer, 1 per 2,000–3,000 sq ft in another.
- [Occuspace FAQ](https://web.occuspace.io/faq)
- **Pricing:** published at about $0.12–$0.20 per sq ft per year, with a quote within 24 h from floor plans. [Occuspace site](https://web.occuspace.io) (via search snippet; the FAQ itself did not restate the figure)
- **Independent test (GSA Green Proving Ground, 2025):** 108 sensors in 31 zones, installed February 2025 and evaluated to early May against manual headcounts.
  - The vendor reports 95% once calibrated.
  - The report notes accuracy "does not improve beyond 8 counts" and that "recalibration is required if occupancy doubles".
  - Source: search excerpt; I could not open the full PDF. [GSA GPG 059 Occupancy Sensing Findings](https://www.gsa.gov/system/files/059-Occupancy%20Sensing-Findings-508.pdf)

**Basking (Germany/US; sensorless analytics on Wi-Fi, badge, booking and sensor data)**
- Wi-Fi integration is pitched as "easiest to setup … lowest cost" because it uses existing infrastructure. [Basking data sources](https://support.basking.io/basking-data-sources)
- **Published pricing:**
  - Occupancy Analytics Starter: "From $1.50 per sq m/yr" across all sites, unlimited users. Includes live feed, historical utilisation, floor heatmaps, insight cards, portfolio overview, report builder and AI Assistant.
  - Pro: "Starter rate + 30%". Adds neighbourhood and business-unit reporting, forecasting, "mobility personas", visit frequency, inter-site analysis and Microsoft 365 Copilot (MCP) integration.
  - Enterprise: custom. Adds "regular data validation studies".
  - Minimum $2,500 per site per year.
  - Data sources included in all tiers: Wi-Fi (Cisco, Meraki, Aruba, Juniper, Extreme), sensor integrations, badge and bookings.
  - Self-serve "Studio" analysis: first job free, $150–$1,200 per job, or $750 per month.
  - "Workplace Data Strategy" engagements from $25,000.
  - SSO appears in its LeaseOps plans.
  - [Basking pricing](https://basking.io/pricing/)
- Competitor critique of Wi-Fi counting: it counts devices, not people. [VergeSense vs Basking](https://www.vergesense.com/resources/compare/vergesense-vs-baskingio)

**Other relevant players (2024–2026)**
- **Verkada (cloud security cameras):** "Occupancy Trends" counts people or vehicles crossing virtual lines drawn on existing camera feeds. A newer dashboard aggregates occupancy across cameras.
  - Included in the camera licence. Trend data is kept 365 days.
  - Verkada's own guide says not to use it "as an exact people counter". Tracking breaks undercount, and loitering on the line overcounts.
  - This is the closest camera-native analogue to Roomlog's door-zone enter/exit.
  - [Verkada help](https://help.verkada.com/verkada-cameras/analytics/people-analytics/occupancy-trends); [Verkada blog](https://verkada.com/blog/new-occupancy-trends-dashboard); [Verkada guide via manuals.plus](https://manuals.plus/verkada/optimize-business-operations-with-occupancy-trends-manual)
- **Cisco Spaces:** Wi-Fi and conferencing-camera based, and a marketplace that resells partners such as Basking and Kontakt.io. [Cisco Spaces Basking listing](https://spaces.cisco.com/store/product/basking-io/); characterised by Density (competitor) in [Density competitors](https://density.io/competitors)
- **Avuity** (camera-free AI/ML plus IR sensors) and **R-Zero** (PIR plus thermal/RGB): Avuity is noted by Butlr as having "no publicly listed SOC 2 or ISO 27001" (competitor claim). [Butlr blog](https://www.butlr.com/blog/best-occupancy-sensors-for-workplace); [Density competitors](https://density.io/competitors)
- **Consolidation:**
  - Tango acquired Locatee (workplace analytics) in March 2024. [GlobeNewswire](https://www.globenewswire.com/news-release/2024/03/05/2840488/0/en/Tango-Leading-Provider-of-Cloud-Based-Real-Estate-and-Facilities-Management-Software-Acquires-Locatee.html)
  - HubStar acquired Relogix (occupancy sensors), date unconfirmed. [Citybiz](https://www.citybiz.co/article/511704/hubstar-acquires-relogix/)
  - OfficeSpace acquired Dojo AI (AI space planning and occupancy analytics), reported October 2025 by secondary deal databases. [Signalbase](https://www.trysignalbase.com/news/acquisitions/dojo-ai-acquired-by-officespace-software-acquisition)

**EU vs US**
- **Germany:** works councils have co-determination rights over technical devices capable of monitoring behaviour or performance (§87(1) no. 6 BetrVG), alongside §26 BDSG and GDPR. Employee consent is often not a valid legal basis.
  - Vendors say camera systems "almost always require works council negotiation" while anonymous non-camera sensors "typically do not". Those are vendor claims, and the legal test is capability to monitor, not the output alone.
  - [Ariadne on works councils](https://www.ariadne.inc/resources/blogs/works-council-people-counting-germany/); [Eurofound](https://apps.eurofound.europa.eu/legislationdb/employee-monitoring-and-surveillance/germany); [Butlr Germany guide](https://www.butlr.com/articles/guide-to-deploying-non-camera-workplace-sensors-in-germany-2026-14f69e31)
- PointGrab publishes a "GDPR-ready guide for European workplaces" to defuse the optical-sensor objection. [PointGrab GDPR guide](https://pointgrab.com/occupancy-sensors-and-privacy-a-gdpr-ready-guide-for-european-workplaces/)
- Butlr's comparison says camera and optical vendors (VergeSense, PointGrab) may need "legal, IT, or employee review … especially in the EU" (competitor claim). [Butlr blog](https://www.butlr.com/blog/best-occupancy-sensors-for-workplace)

### Inferences
- **Roomlog is in the "on-device camera" camp with VergeSense, XY Sense, PointGrab and Xovis.** Every one of those vendors wins buyer trust with the same three moves:
  1. Images never leave the sensor; only counts or coordinates do.
  2. A SOC 2 or ISO 27001 badge.
  3. A written privacy or GDPR brief.
  Roomlog's "runs locally, no video by default" matches move 1 architecturally. It lacks moves 2 and 3, the paperwork and certification. That is the gap enterprise buyers will notice first.
- **Roomlog measures things no occupancy vendor sells:** posture, sit-down and stand-up events, phone use, phone calls and computer work. The closest analogues are Butlr's "dwell time and movement" and VergeSense's "passive occupancy". This is a real differentiator for "how space is used" questions. But phone-use and computer-work labels read as productivity monitoring. Every vendor explicitly disclaims that, and it is what triggers works councils and backlash (see Q4). It is likely to be a liability with EU buyers unless it can be switched off per deployment and aggregated by default.
- **Pricing anchors for a small buyer:**
  - Density Waffle: about $279 hardware plus $96 per room per year or $30 per desk per year.
  - Occuspace: about $0.12–$0.20 per sq ft per year.
  - Basking: $1.50 per m² per year (about $0.14 per sq ft) with a $2,500 per site per year minimum.
  - Installation: a third-party Density install was about $2,200 per unit.
  A camera product that reuses existing IP cameras or a cheap webcam, as Verkada does inside its licence, can compete on near-zero hardware and install cost. That is a stronger pitch for SMB founders than per-sensor pricing.
- **Accuracy messaging is maturing past "99%".** Density's tolerance-based metrics (Time Within Tolerance, drift, capped count) are the model for a credible spec. Roomlog already scores against MM-Office and MEVA, so it can publish metric definitions and conditions in the same style.

### Gaps
- No official list prices found for VergeSense, Butlr, XY Sense, PointGrab, Xovis, Kontakt.io, Freespace or Haltian. Only aggregator, reseller or competitor figures, as cited.
- Could not open Freespace, Haltian or DT pages directly (DNS failures), or G2/Capterra (403). Their details come from search excerpts of those pages.
- Could not confirm XY Sense's SOC 2 or ISO 27001 status, or Density's certification level, from primary sources in this pass.
- No confirmation of Slack/Teams alerting or webhooks for Density or VergeSense. Butlr states it has webhooks.
- EU AI Act implications for camera-based workplace analytics (for example, rules on emotion recognition or biometric categorisation at work) were not researched here. Check them separately before marketing posture or "phone use" detection in the EU.
- No primary source found for a US legal risk (for example, NLRB views on workplace surveillance) specific to occupancy sensors.

## Q2. Which features are table stakes and which are differentiators?

### Takeaway
Table stakes, offered by nearly every vendor:
- anonymous people counts and occupancy by room, desk or zone
- historical utilisation trends and peak vs average
- floor heatmaps
- an API
- a portfolio-level dashboard or report
- a privacy-by-design story
- a SOC 2 or ISO 27001 badge

Differentiators, offered by only one or two vendors:
- multi-source data fusion (Wi-Fi, badge, booking)
- AI assistants and forecasting for unmeasured sites
- published benchmark indices
- capped or tolerance-based accuracy reporting
- passive-occupancy detection (bags, laptops)
- self-install hardware with transparent prices
- bundled advisory or consulting

### Cited Findings
- **Counts, utilisation and heatmaps (table stakes):**
  - Density Atlas 2.0 has heatmaps and reporting ([Density](https://density.io/resources/atlas-heatmaps-observations-reporting)).
  - Basking Starter includes floor heatmaps, historical utilisation and portfolio overview ([Basking pricing](https://basking.io/pricing/)).
  - XY Sense offers "live views, heatmaps, dashboards, replays, API" ([VergeSense vs XY Sense](https://www.vergesense.com/resources/compare/vergesense-vs-xy-sense)).
  - Haltian's digital twin shows desk and room occupancy and usage rates ([Haltian](https://haltian.com/solutions/office-space-utilization/)).
  - Verkada aggregates real-time and historic occupancy across cameras ([Verkada blog](https://verkada.com/blog/new-occupancy-trends-dashboard)).
- **API access (table stakes):**
  - Density software "includes all our applications and API" ([Density pricing](https://density.io/pricing)).
  - Butlr has APIs and webhooks ([Butlr support](https://support.butlr.io/hc/en-us/articles/46202871860877-Supported-Products-Applications)).
  - Occuspace has an API page ([Occuspace FAQ](https://web.occuspace.io/faq)).
  - Kontakt.io has open-standard APIs and SDKs ([Kontakt.io](https://kontakt.io/solutions/workspace/)).
  - Butlr notes VergeSense, PointGrab and Density all offer API access ([Butlr blog](https://www.butlr.com/blog/best-occupancy-sensors-for-workplace)).
- **Security certification (table stakes for enterprise):**
  - Butlr: SOC 2 Type II ([Butlr privacy](https://www.butlr.com/privacy)).
  - VergeSense: SOC 2 Type II and ISO 27001 ([VergeSense brief](https://www.vergesense.com/product/privacy-and-security-brief)).
  - Freespace: ISO 27001:2022 ([Freespace](https://www.afreespace.com/news/freespace-achieves-iso-iec-270012022-certification/)).
  - Kontakt.io: SOC 2 and HIPAA ([Kontakt.io](https://kontakt.io/solutions/workspace/)).
  - Occuspace: third-party pentests ([Occuspace FAQ](https://web.occuspace.io/faq)).
  - Lacking a listed SOC 2 or ISO cert is cited as a weakness by competitors, as in Butlr on Avuity ([Butlr blog](https://www.butlr.com/blog/best-occupancy-sensors-for-workplace)).
- **"Anonymous by design" (table stakes):** every vendor profiled claims "no PII". Density ([Density competitors](https://density.io/competitors)), Butlr ([Butlr blog](https://www.butlr.com/blog/best-occupancy-sensors-for-workplace)), Freespace ([Freespace](https://afreespace.com/news/making-sense-of-privacy-optical-vs-non-optical-sensors-at-work)), Occuspace ([Occuspace FAQ](https://web.occuspace.io/faq)), XY Sense ([Snowflake](https://www.snowflake.com/en/customers/all-customers/video/xy-sense/)) and Xovis ([Bumbee Labs](https://bumbeelabs.com/solutions/xovis-people-counting-analytics/)).
- **SSO and unlimited users (common in software-led vendors):** Basking includes SSO in LeaseOps plans and unlimited users on every plan ([Basking pricing](https://basking.io/pricing/)). Density's 2024 enterprise package includes up to 50 Atlas seats ([Density 2024](https://density.io/pricing/cab2024)).
- **Differentiator: multi-source fusion.** VergeSense fuses Wi-Fi, badge, booking and VC data ([VergeSense vs XY Sense](https://www.vergesense.com/resources/compare/vergesense-vs-xy-sense)). Basking fuses Wi-Fi, sensors, badge, bookings and headcount allocation ([Basking pricing](https://basking.io/pricing/)).
- **Differentiator: AI assistant, forecasting and prediction for unmeasured space.**
  - VergeSense: Large Spatial Model, Workplace Assistant and Predictive Planning ([VergeSense vs XY Sense](https://www.vergesense.com/resources/compare/vergesense-vs-xy-sense)).
  - Basking: AI Assistant, plus forecasting and Microsoft 365 Copilot (MCP) in Pro ([Basking pricing](https://basking.io/pricing/)).
  - Kontakt.io: "Curiosity Engine (AI)" and data lakehouse ([Kontakt.io](https://kontakt.io/solutions/workspace/)).
- **Differentiator: benchmark indices.** VergeSense's Occupancy Intelligence Index (9th edition) and XY Sense's Workplace Utilization Index ([VergeSense vs XY Sense](https://www.vergesense.com/resources/compare/vergesense-vs-xy-sense)). Basking Studio Pro includes "benchmark corpus access" ([Basking pricing](https://basking.io/pricing/)).
- **Differentiator: transparent self-serve pricing and self-install.** Density Waffle has a public price list and is self-installable ([Density pricing](https://density.io/pricing); [BusinessWire](https://www.businesswire.com/news/home/20241014409432/en/Density-Unveils-Self-Installable-Sensor-for-Real-Time-People-Count)). Basking publishes rates and a free first Studio job ([Basking pricing](https://basking.io/pricing/)). Most others are "contact sales" ([Butlr blog](https://www.butlr.com/blog/best-occupancy-sensors-for-workplace)).
- **Differentiator: advisory bundled with data.** Density advisory at $250 per hour ([Density 2024](https://density.io/pricing/cab2024)), VergeSense strategic advisory ([VergeSense](https://vergesense.com/solutions/strategic-advisory-services)), Basking "Workplace Data Strategy" from $25k ([Basking pricing](https://basking.io/pricing/)).
- **Differentiator: operational automations.**
  - Auto-release of unused booked rooms ("ghost meetings"): Density telecom case ([Density](https://density.io/resources/case-study-how-density-helped-a-major-telecom-bust-ghost-meetings-bettering-efficiency-and-vibes)) and Butlr/Lendlease ([casestudies.com](https://www.casestudies.com/company/butlr/case-study/lendlease-customer-case-study)).
  - Usage-based cleaning triggers: Butlr ([Butlr search excerpt](https://www.butlr.com/blog/occupancy-data-energy-savings-benchmarks-building-type)).
  - Integration into the BMS: Freespace ([Freespace](https://www.afreespace.com/case-studies/integrating-occupancy-and-air-quality-data-into-bms-system-at-a-major-public-sector-client/)).
- **Third-party alerting:** deskbird (a desk-booking tool, not a sensor vendor) advertises Slack, Teams or email notifications when floors approach capacity. This suggests alerts are expected in the adjacent tool category. [deskbird](https://www.deskbird.com/integration/workflows-automation)

### Inferences
- **Roomlog already has:**
  - anonymous counts
  - occupancy over time
  - visits and time spent
  - per-camera views
  - event log and CSV export
  - a printable report
  That covers the core table stakes for a single site.
- **Missing table stakes for enterprise sales:**
  - an API or webhook
  - floor heatmaps
  - peak vs average utilisation against a target
  - multi-site portfolio view
  - SSO and roles
  - a security attestation
- **Cheapest table stake to add:** a heatmap. Roomlog already has per-person XY tracks from the pose and tracker pipeline, so a heatmap is mostly a rendering task.
- **Credible differentiators for a small local-first camera product:**
  - Per-person dwell, sit and stand timing at seat level: richer than Density's capped 0/1/2/3+ count or PIR desk sensors that need 5–10 min to register.
  - Zero new hardware: reuses existing cameras, unlike Verkada's line-crossing estimates, which Verkada itself calls inexact.
  - Fully on-premise data: no cloud. Most vendors send data to their cloud, for example Occuspace on AWS ([Occuspace FAQ](https://web.occuspace.io/faq)).
  - Transparent published accuracy methodology.
- **Lower-priority features:** AI assistants and portfolio forecasting are where the large vendors are heading. They need multi-site data volume Roomlog does not have, so they are lower priority than API, heatmaps and certification.

### Gaps
- No independent feature matrix (for example, from Verdantix) covering these occupancy vendors in 2025–2026 was found. The latest relevant Verdantix benchmark found was 2022 ("all 15 vendors offered a credible platform for near real-time space monitoring", via search summary). [Verdantix 2022 benchmark](https://www.verdantix.com/venture/report/smart-building-iot-platform-benchmark-space-and-workplace-functionality)
- Whether Density, VergeSense or XY Sense offer RBAC or SSO in their standard tiers was not confirmed from primary sources.

## Q3. What customer outcomes and case-study numbers do vendors publish, and what market benchmarks frame the buying decision?

### Takeaway
Vendors sell almost entirely on real-estate savings from consolidation: floors closed, leases exited, $ saved. Secondary claims are on cleaning-cost cuts and "ghost meeting" reduction. Headline figures run from $280K per year to $100M, typically from finding that measured utilisation (5–20% at some sites) is far below assumed. All of these are vendor-published and unaudited. Independent benchmarks (CBRE) put global average office utilisation at 53% in 2025 against a 65% target, with peaks at 80%. The peak-vs-average gap is the core sizing problem buyers are trying to solve.

### Cited Findings
**VergeSense (vendor claims)**
- Fresenius Medical Care: $60M saved over 10 years from HQ consolidation. One building averaged 20% utilisation. [VergeSense Fresenius](https://www.vergesense.com/customers/case-studies/fresenius); [casestudies.com](https://www.casestudies.com/company/vergesense1/case-study/fresenius-medical-care-saves-60m-with-vergesense)
- Global food manufacturer (Chicago HQ): six-month study found about 5% average and 25% peak capacity use. Enabled a 75% footprint reduction and $715K per year in cost avoidance. [VergeSense PDF](https://vergesense.com/hubfs/Portfolio%20Evaluation%20-%20Food%20Manufacturer.pdf); [VergeSense case](https://www.vergesense.com/customers/case-studies/food-manufacturer)
- Healthcare equipment provider: $6M per year in lease savings from consolidating one of two HQ buildings. [VergeSense PDF](https://vergesense.com/hubfs/Portfolio%20Evaluation%20-%20Healthcare%20Equipment%20Provider.pdf)
- Australian financial services firm: moved from 14 to 11 floors, saving $18M over 3 years. [VergeSense case](https://www.vergesense.com/customers/case-studies/australian-financial-services)
- Financial services satellite office: 90-day study led to closure, about $280K per year saved. [VergeSense advisory](https://vergesense.com/solutions/strategic-advisory-services)
- Rapid7: $1.5M saved on build-out or renovation. [casestudies.com](https://www.casestudies.com/company/vergesense1/case-study/rapid7-saves-15m-on-office-redesign-with-vergesense)
- Consulting firm (Hudson Yards): eliminated 4,100 hours of ghosted meetings. [casestudies.com](https://www.casestudies.com/company/vergesense1/case-study/hudson-yards-office-management-consulting-firm-eliminates-4100-hours-of-ghosted-meetings-with-vergesense)
- Global financial services firm: cleaning costs cut by 50%. [casestudies.com](https://www.casestudies.com/company/vergesense1/case-study/global-bank-reduces-cleaning-costs-by-50-with-vergesense)

**Density (vendor claims)**
- E-commerce company: saves $1M+ per year by increasing office capacity 18%. [Density case](https://density.io/resources/how-density-helped-a-top-e-commerce-company-save-1m-a-year)
- Telecom client: closed 3 of 7 floors. Desks used at least 1 h per day rose from 20% to 50%, while peak attendance held (about 301 before, 307 after). It also cites "more than 80% of desks unused on an average day". [Density "Less is more"](https://density.io/resources/less-is-more-a-success-story-on-downsizing-office-space)
- Telecom ghost-meeting automation with auto-release of rooms. [Density telecom](https://density.io/resources/case-study-how-density-helped-a-major-telecom-bust-ghost-meetings-bettering-efficiency-and-vibes)
- Global tech company: cleaning expenses cut 30% by matching schedules to occupancy. [Density OPEX](https://density.io/resources/reducing-opex-with-density) (figure via search summary)

**Freespace (vendor claims)**
- Global insurer: sensors on 150+ desks informed a "targeted further 33% office space reduction", about 2M sq ft and about $100M saved. [Freespace case](https://www.afreespace.com/case-studies/how-a-global-insurance-firm-saved-100m-through-data-led-real-estate-optimization/)
- Energy/oil company: 751 desks monitored, giving the first view of actual vs designed use. No reduction figure in the excerpt. [Freespace case](https://www.afreespace.com/case-studies/from-40-to-fully-optimized-the-data-driven-workplace-transformation-of-a-leading-energy-oil-company/)
- Older claim (dated) under Freespace's legal name Workplace Fabric: "up to 20%" real-estate cost savings. [Electric Imp](https://electricimp.com/?p=2132)

**Butlr (vendor claims)**
- Smart cleaning: average saving of $1,400 per restroom per year across its customer base. [Butlr (search excerpt)](https://www.butlr.com/blog/occupancy-data-energy-savings-benchmarks-building-type)
- Lendlease: automated room release across international offices, with data piped into Podium Property Insights. No % figure in the excerpt. [casestudies.com](https://www.casestudies.com/company/butlr/case-study/lendlease-customer-case-study)

**XY Sense (vendor or partner claims)**
- Xero: deployed across 12 locations. A Wellington floor was reworked to reduce costs. No figures. [casestudies.com](https://www.casestudies.com/company/xy-sense/case-study/how-xero-is-building-the-office-of-the-future-with-xy-sense)
- Snowflake: dashboard load time fell from 5 min to 5 s. [Snowflake](https://www.snowflake.com/en/customers/all-customers/video/xy-sense/)

**Independent market benchmarks (CBRE)**
- Global average utilisation was 53% in 2025, up from 38% in 2024 and 35% in 2023. Most respondents target 65%. Average peak utilisation is 80%, the first time it has hit target since early 2020.
- 87% of organisations set utilisation targets, and nearly half aim for 76–85%. Increasing utilisation is the top goal for 81% of CRE teams.
- Seat-sharing targets are mostly 1.01–1.49 people per seat.
- 69% say more than 40% of workers lack a designated desk. 70% say employees come in less than leaders expect.
- CBRE urges tracking "not just who is present, but how, when and why spaces are used".
- [Facilities Dive on CBRE 2026 GWOIR, 10 Feb 2026](https://www.facilitiesdive.com/news/all-eyes-on-utilization-how-cre-leaders-are-rethinking-building-space/811839/); [CBRE 2026 GWOIR Part 1](https://mktgdocs.cbre.com/2299/f0552a47-35f1-43e4-a639-0fc885e56f1c-1624140863/2026_GWOIR_Part_1_SECURE.pdf); [Facilities Dive on peak 80%](https://www.facilitiesdive.com/news/peak-office-use-hits-80-topping-pre-pandemic-levels-cbre/825790/)
- CBRE 2025 Americas Occupier Sentiment: 73% say peak days are effectively at capacity, but only 34% say the office is at capacity on average. [CBRE 2025 Americas Occupier Sentiment Survey](https://www.cbre.com/insights/reports/2025-americas-office-occupier-sentiment-survey?linkId=852290141) (via search summary)

**Vendor survey**
- Butlr survey (April 2026): "4 out of 5 commercial real estate and workplace executives lack the right data to lower office costs". The headline is from the press release title; I could not open the body for sample size. [BusinessWire](https://www.businesswire.com/news/home/20260402859075/en/4-Out-of-5-Commercial-Real-Estate-and-Workplace-Executives-Lack-the-Right-Data-to-Lower-Office-Costs)

### Inferences
- **The buyer's job is right-sizing.** The persuasive artefact is a before/after with floors or sq ft removed, $ saved, and a utilisation number far below assumption (5–20%), plus proof that peak demand still fits (Density's 301 → 307 peak).
- **What Roomlog's printable report should state in those terms:**
  - peak vs average occupancy
  - % of seats used at least 1 h per day
  - utilisation vs a 65% target
  - seats needed at peak
  - a seat-sharing ratio
- **Roomlog's metric fit:** CBRE's "how, when and why spaces are used" framing is a natural fit for Roomlog's activity labels (sitting, standing, computer work). Using them in aggregate as space-use metrics, not per-person, keeps them on the right side of the privacy line.
- **Secondary ROI stories that fit a single-office customer:** cleaning-cost reduction and ghost-meeting reclaim. Roomlog would need a booking-calendar integration to show "booked but empty".

### Gaps
- No independent audit of any vendor's savings figures was found. All case-study numbers are vendor-published.
- Full CBRE PDF and Butlr survey bodies were not opened (403 or DNS failures). Figures come from trade-press coverage and search summaries.
- No published case studies were found for PointGrab, Xovis (office), Haltian, Kontakt.io (office) or Occuspace (office) in this pass.

## Q4. Known weaknesses, complaints and gaps (reviews, analysts, independent tests, backlash)

### Takeaway
There are almost no public user reviews: VergeSense has 0 on G2, and G2 and Capterra pages for others were blocked or empty. Weaknesses therefore surface mainly through:
- vendors attacking each other (battery life, double-counting, PII, accuracy under crowding)
- vendors' own accuracy caveats (Density caps counts at 3+, Butlr has temperature and spacing limits, Verkada says its count is inexact)
- one independent government test (GSA on Occuspace)
- a long record of employee and union backlash against desk sensors, especially where they look like individual monitoring

### Cited Findings
**Review scarcity**
- G2 shows "VergeSense Reviews (0)" and "not enough reviews … to provide buying insight". [G2 VergeSense](https://www.g2.com/products/vergesense/reviews); [G2 seller page](https://www.g2.com/sellers/vergesense)
- No Capterra or G2 review text could be retrieved for Density, Butlr, Freespace or Basking (HTTP 403 or no results). Examples: [G2 Density](https://www.g2.com/products/density/reviews), [Capterra Basking](https://www.capterra.com/p/217558/Basking/)

**Accuracy limits stated by vendors themselves**
- Density Waffle undercounts in crowded rooms, so it reports 0/1/2/3+ only. [Density](https://density.io/resources/the-truth-behind-99-accurate-occupancy-sensors)
- Butlr's accuracy degrades outside 18–29 °C, with people closer than 60 cm, or with occluding objects. [Butlr guide](https://support.butlr.io/hc/en-us/articles/38063486037901-Accuracy-Evaluation-Guide-Traffic-Sensors)
- Verkada says not to use Occupancy Trends "as an exact people counter". Tracking breaks undercount, and loitering on the line overcounts. [Verkada guide](https://manuals.plus/verkada/optimize-business-operations-with-occupancy-trends-manual)
- PIR (Freespace ONE, Haltian PRESENCE) "provides presence but not accurate counts; can miss stationary people". [Butlr UK buyer's guide](https://www.butlr.com/articles/office-occupancy-sensors-uk-2026-privacy-first-buyers-guide-b1cd5ee6) (competitor-authored)
- DT's desk sensor takes 5–10 min to register a sitter. [DT datasheet](https://support.disruptive-technologies.com/hc/article_attachments/8999609554588)

**Independent test**
- GSA Green Proving Ground (2025) on Occuspace: accuracy "does not improve beyond 8 counts", and "recalibration is required if occupancy doubles" (search excerpt). [GSA GPG](https://www.gsa.gov/system/files/059-Occupancy%20Sensing-Findings-508.pdf)

**Competitor critiques (self-interested)**
- Density on battery sensors (Butlr, VergeSense): "as little as 1/4 of the marketed battery life". Low sampling means data "cannot actually be real time". [Density competitors](https://density.io/competitors); [Density battery critique](https://www.density.io/resources/battery-powered-sensors-new-hype-same-problems)
- Density on Cisco Spaces (Wi-Fi): one person's three devices count as three people, with 5 m positional accuracy. [Density competitors](https://density.io/competitors)
- VergeSense on Wi-Fi analytics (Basking): counts devices, not people. [VergeSense vs Basking](https://www.vergesense.com/resources/compare/vergesense-vs-baskingio)
- Butlr on camera vendors:
  - VergeSense: privacy, legal and works-council review, selective coverage, slow phased rollouts.
  - PointGrab: calibration-heavy installs.
  - XY Sense: sampled coverage gaps.
  - Density: Waffle's 0/1/2/3+ cap, and wired sensors need professional install.
  - [Butlr blog](https://www.butlr.com/blog/best-occupancy-sensors-for-workplace)
- VergeSense on XY Sense: the 3,000 sq ft per sensor figure is "theoretical", and installs need PoE daisy-chain cabling, "strongest in new builds". [VergeSense vs XY Sense](https://www.vergesense.com/resources/compare/vergesense-vs-xy-sense)
- Butlr's own blog concedes it is API-first without a built-in dashboard comparable to Density Atlas (via search summary of [Butlr vs Density](https://www.butlr.com/blog/butlr-vs-density)). A third-party roundup flags its custom pricing as a drawback ([FindArticles](https://www.findarticles.com/5-best-occupancy-sensor-platforms-for-smarter-workplace-decisions/)).

**Hidden costs**
- Third-party installation of wired sensors was about $2,200 per unit in Density's 2024 quote. [Density 2024](https://density.io/pricing/cab2024)
- VergeSense charges $200 per sensor to redeploy (aggregator). [FitGap](https://us.fitgap.com/products/018865/vergesense)
- Basking has a $2,500 per site per year minimum. [Basking pricing](https://basking.io/pricing/)

**Employee and union backlash (dated but still cited by vendors and HR press)**
- Daily Telegraph (2016): OccupEye under-desk sensors were removed after NUJ protest. [HR Review](https://hrreview.co.uk/hr-news/nuj-criticises-daily-telegraph-for-monitoring-journalists-desk-time/60794)
- Barclays (2017): "The sensors aren't monitoring people or their productivity". [Raconteur](https://www.raconteur.net/future-of-work/employee-tracking-workplace-tech); [Bloomberg 2017](https://www.bloomberg.com/news/articles/2017-02-14/new-office-sensors-know-when-you-leave-your-desk)
- Union uproar over heat-and-motion desk sensors at Québecor. [HCAMag](https://www.hcamag.com/us/news/general/union-uproar-over-employee-tracking-devices/157230); [HR Reporter](https://www.hrreporter.com/focus-areas/culture-and-engagement/should-employers-use-heat-sensors-to-track-office-attendance/394735)
- A Norwegian institute's under-desk heat sensors were redesigned after privacy concerns. [Times Higher Education](https://www.timeshighereducation.com/node/728254)
- Northeastern University students protested heat-sensing desk monitors (2022). [Hackaday](https://hackaday.com/2022/12/12/students-rebel-against-heat-sensing-crotch-monitor-surveillance-devices)
- SHRM: desk sensors can cause employee anxiety. [SHRM](https://www.shrm.org:443/topics-tools/news/technology/office-desk-sensors-can-cause-employee-anxiety)
- A trade-press opinion piece called DT-style desk sensors "a pathetic sensor for paranoid managers" (2022). [Electropages](https://electropages.com/blog/2022/09/desk-occupancy-sensor-pathetic-sensor-paranoid-managers)
- Density markets privacy as a buying criterion. [Density on prioritising workplace privacy](https://density.io/resources/prioritizing-workplace-privacy)

### Inferences
- **The two most-cited weaknesses in this market are accuracy under crowding and privacy perception.** Roomlog's camera plus pose tracking should do well on crowding at seat level (it sees individuals, not heat blobs or device counts). It starts behind on perception because "camera" is the word competitors use as a scare term.
- **Phone-call and computer-work detection is the riskiest Roomlog feature commercially.** It is exactly the "monitoring people or their productivity" behaviour that Barclays and the Telegraph were attacked for. For occupancy buyers it should probably be:
  - off by default
  - aggregate-only (for example, "% of seated time with a computer in use per zone")
  - explicitly excluded from any per-person view
- **Lack of public reviews means buyers lean on references, pilots and accuracy methodology.** A small vendor can compete with a free pilot report and a reproducible accuracy write-up. That mirrors Basking's free first job and Density's metric definitions.

### Gaps
- No G2, Capterra or Reddit user-complaint text was retrievable for Density, Butlr, Freespace, Basking or Haltian. The review-site pages were blocked, and Reddit was not reached in this pass.
- No 2024–2026 analyst critique (Gartner or Verdantix) of specific occupancy vendors was found. The latest Verdantix work surfaced covers CPIP/IWMS (Jan 2025) and IoT building platforms (2024), not occupancy sensors specifically. [Verdantix CPIP 2025](https://www.verdantix.com/insights/press-release/new-report-reveals-surging-demand-for-connected-portfolio-intelligence-platforms-cpips-in-drive-for-real-estate-optimization); [Verdantix IoT 2024](https://www.verdantix.com/report/real-estate-built-environment/green-quadrant-iot-digital-platforms-for-building-operations-2024)
- The full GSA report methodology and per-zone accuracy numbers were not retrieved (DNS failure on gsa.gov).
