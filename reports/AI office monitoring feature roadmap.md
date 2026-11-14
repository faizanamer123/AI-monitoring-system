# Measure the space, not the people

Roomlog becomes worth buying when it sells **space intelligence from cameras an office already owns**: zone, desk and room occupancy, sizing for the busiest day, and a report that ends in a money figure. It has to prove this with **published accuracy measured by a stated method**, and its unique activity signals (posture, phone use, calls, computer work) should ship **off by default and only as aggregates**. Buyers pay for one decision. CBRE puts 2025 global office utilisation at **53% against an 80% peak**, and the strongest vendor case turned one building's data into **$1.02M a year of savings on $137k of software (7.4×)**. Every competitor already sells anonymous counts with heatmaps, an API, a SOC 2 or ISO 27001 badge and a privacy brief. Roomlog has the counts and a stronger local-first design. It lacks zone and desk utilisation, alerts, integrations, accounts, multi-site, security paperwork and a licence of its own. Two dependencies also limit commercial use: the library that runs YOLO11 is licensed under the AGPL-3.0, and the MM-Office data used to tune the rules is licensed for non-commercial research only. The activity signals are both Roomlog's clearest differentiator and its largest liability. In the EU, per-person activity logs count as worker monitoring: they need a data-protection impact assessment (DPIA) and works-council agreement, and they become **high-risk under the AI Act from 2 December 2027**. In every market they read as "bossware". Sell them as evidence for space planning, such as demand for phone booths and focus rooms, behind per-site switches and a five-person minimum group size. Face-recognition attendance, emotion or engagement inference and per-person productivity scores should never be built. Today's scores (sit-down/stand-up F1 0.447, door exits 0.433, phone use 0.515, calls 7 of 40) come from research benchmarks and cannot be compared with the 95–99% figures vendors quote, so an on-site counting test comes first. The roadmap below has three phases:

- **Now (0–3 months):** make Roomlog sellable for a paid pilot.
- **Next (3–9 months):** win the first paying sites with alerts, calendar and Microsoft integrations, phone detection that reports results per camera angle, and single sign-on (SSO).
- **Later (9–24 months):** multi-site, certification and AI Act readiness before the December 2027 deadline.

## Five sensing camps sell counts, and none proves how well it sees

The office-analytics market sells one core product, anonymous people counts and utilisation trends, through five sensing technologies:

- **Radar:** Density.
- **Thermal:** Butlr, Kontakt.io.
- **On-device optical sensors:** VergeSense, XY Sense, PointGrab, Xovis.
- **PIR and under-desk heat sensors:** Freespace, Haltian, Disruptive Technologies.
- **Signal-based analytics** on Wi-Fi, BLE or badge data: Basking, Occuspace, Cisco Spaces.

All of them report occupancy by room, desk or zone, add heatmaps, an API and a portfolio dashboard, and win trust with a privacy-by-design story plus a SOC 2 or ISO 27001 certificate ([Density](https://density.io/competitors); [VergeSense](https://www.vergesense.com/product/privacy-and-security-brief); [Butlr](https://www.butlr.com/blog/best-occupancy-sensors-for-workplace)). Three adjacent categories compete for the same budget. Cloud camera platforms (Verkada, Rhombus, Spot AI, Coram, Ambient, Avigilon) have added line-crossing and occupancy counts to their security products. Edge camera makers (Axis, Hanwha, Hikvision) run analytics on the camera itself. Workplace apps such as Envoy, Kadence and Microsoft Places record check-ins that people declare themselves or that come from badges. The category is consolidating: Tango bought Locatee in 2024 and OfficeSpace reportedly bought Dojo AI in 2025 ([GlobeNewswire](https://www.globenewswire.com/news-release/2024/03/05/2840488/0/en/Tango-Leading-Provider-of-Cloud-Based-Real-Estate-and-Facilities-Management-Software-Acquires-Locatee.html); [Signalbase](https://www.trysignalbase.com/news/acquisitions/dojo-ai-acquired-by-officespace-software-acquisition)). The large vendors are also adding data fusion, AI assistants and forecasting on top of their counts.

| Camp | Leading vendors | What buyers get | Published accuracy and price | Weak spot Roomlog can hit |
|---|---|---|---|---|
| Radar | Density | Room, desk, open-area and entry counts; Atlas heatmaps and API | Rooms 99% occupied-vs-vacant, but counts capped at "3+"; open areas ≥90% of time within tolerance; $279 sensor plus $8/room or $2.50/desk per month; third-party install about $2,200/unit ([Density](https://density.io/pricing); [Density 2024 quote](https://density.io/pricing/cab2024)) | New hardware and installation; no activity data |
| Thermal | Butlr, Kontakt.io | Headcounts, dwell, API and webhooks | About 95% claimed; errors outside 18–29 °C and when people stand closer than 60 cm; quote-only ([Butlr guide](https://support.butlr.io/hc/en-us/articles/38063486037901-Accuracy-Evaluation-Guide-Traffic-Sensors)) | API-first with a thin dashboard; no activity data |
| On-device optical | VergeSense, XY Sense, PointGrab, Xovis | Area counts or XY positions; VergeSense fuses Wi-Fi, badge and booking data and detects "passive occupancy" (bags, laptops) | 95–99% claimed; VergeSense SOC 2 Type II and ISO 27001; quote-only ([VergeSense vs XY Sense](https://www.vergesense.com/resources/compare/vergesense-vs-xy-sense)) | Still new sensors, and still a "camera" to works councils |
| PIR and under-desk | Freespace, Haltian, Disruptive Technologies | Desk and room presence | Disruptive Technologies' sensor registers a sitter after 5–10 minutes; PIR misses people sitting still ([DT datasheet](https://support.disruptive-technologies.com/hc/article_attachments/8999609554588)) | Slow and coarse |
| Signals (Wi-Fi, BLE, badge) | Basking, Occuspace, Cisco Spaces | Software analytics on existing infrastructure | Basking from $1.50/m²/yr with a $2,500/site minimum; Occuspace about $0.12–0.20/sq ft/yr; in the US GSA test, accuracy stops improving beyond 8 counts ([Basking](https://basking.io/pricing/); [GSA](https://www.gsa.gov/system/files/059-Occupancy%20Sensing-Findings-508.pdf)) | Counts devices, not people |
| Cloud camera platforms | Verkada, Rhombus, Spot AI, Coram, Ambient, Avigilon | Line crossing, occupancy estimates, security alerts, natural-language search, custom events defined by a language model | Verkada says its count is not exact; licences about $149–249 per camera per year; Rhombus occupancy counting launched for Enterprise licences only ([GlobeNewswire](https://www.globenewswire.com/news-release/2025/07/24/3120786/0/en/rhombus-expands-ai-powered-operational-analytics-by-launching-line-crossing-and-occupancy-counting.html)) | Built for security first; licence lock-in; video kept in the cloud |
| Edge camera makers | Axis, Hanwha, Hikvision | On-camera counting and loitering; Hikvision flags "phone use" and "sleep on duty" | Axis sets a 95% on-site check target but publishes no overall figure; Hikvision is on the FCC Covered List | Tied to their hardware; supply-chain stigma |
| Workplace apps and bossware | Envoy, Kadence, Microsoft Places, ActivTrak, Hubstaff | Bookings, check-ins, hybrid-policy compliance; tracking of activity on the computer | Apps about $2.50–5 per user per month; Envoy $5 per bookable resource per month; bossware $4–25 per user per month ([Envoy](https://envoy.com/pricing)) | Check-ins are self-declared or limited to the screen; backlash against bossware |

Camera platforms set a different bar. By 2025 Verkada, Rhombus, Spot AI, Eagle Eye and Avigilon had all added three things: natural-language video search, one timeline across all cameras, and "custom events" that a language model detects from a plain-text description. Rhombus even uses **"Phone Usage" as its example custom alert** ([Verkada](https://www.verkada.com/updates/october-2025-product-updates/); [Rhombus](https://www.rhombus.com/ai-insights/)). Yet their new releases target security, safety and retail (tailgating, slip-and-fall, queues, conversion from checkout data), not how offices are used. Office "work behaviour" exists only as alarms. Hikvision's DeepinMind recorder flags absence, sleeping on duty and phone use on at most four channels ([Hikvision datasheet](https://specsheets.dvs.co.uk/iDS-9632NXI-I8BA.pdf)), and Hikvision equipment has been on the **FCC Covered List since 2022** ([FCC](https://www.fcc.gov/laboratory-division/equipment-authorization-approval-guide/equipment-authorization-system)). Nobody sells an identity-free log of how a space is used.

The market's soft spot is proof. Almost every accuracy figure is self-reported:

- **Verkada tells customers not to use its occupancy trends "as an exact people counter"** ([Verkada guide](https://manuals.plus/verkada/optimize-business-operations-with-occupancy-trends-manual)).
- **Axis declines to publish an overall counting accuracy**, because lab numbers do not carry over to real sites ([Axis](https://whitepapers.axis.com/download/wp_people_counting_technologies_t10157830_2501.pdf)).
- **No security vendor found publishes precision, recall or false-alarm rates for phone detection.** That covers Hikvision, Dahua, Rhombus, Verkada and IntelliSee, whose 2025 phone detector launched without any metrics ([NSCA](https://www.nsca.org/?p=14703)).

User reviews barely exist: VergeSense shows **zero G2 reviews** ([G2](https://www.g2.com/products/vergesense/reviews)). The only independent test found, the US GSA's 2025 trial of Occuspace, reported that accuracy "does not improve beyond 8 counts" and needs recalibration if occupancy doubles ([GSA](https://www.gsa.gov/system/files/059-Occupancy%20Sensing-Findings-508.pdf)). Density is the exception worth copying. It replaced "99%" with one metric per task ([Density](https://density.io/resources/the-truth-behind-99-accurate-occupancy-sensors)):

- **Rooms:** 99% correct on occupied vs available, with counts capped at 3+.
- **Open areas:** at least 90% of time "within tolerance" of the true headcount.
- **Entrances:** under 5% daily drift in the entry count.

Roomlog can win on five fronts:

1. **It needs no new hardware.** Density's 2024 enterprise quote priced sensors at $299 each and third-party installation at about **$2,200 per unit** ([Density](https://density.io/pricing/cab2024)). Running on existing cameras removes both costs.
2. **Its data stays on site, and there is no licence that can lock the customer out.** Verkada's 2021 breach exposed customer cameras and ended in a **$2.95M FTC penalty** in 2024 ([BleepingComputer](https://www.bleepingcomputer.com/news/security/verkada-to-pay-295m-for-security-failures-leading-to-breaches/)). Verkada devices stop working as expected if they are not returned within 30 days of licence expiry ([Verkada help](https://help.verkada.com/en/articles/6326364-calculate-license-expiration-date)).
3. **A camera sees seated people the moment they sit down.** Under-desk sensors take 5–10 minutes to register a sitter, PIR misses people who sit still, and Density's room sensor caps its count at three.
4. **It can show how a space is used, not just whether it is used.** CBRE urges tracking "not just who is present, but how, when and why spaces are used" ([Facilities Dive on CBRE](https://www.facilitiesdive.com/news/all-eyes-on-utilization-how-cre-leaders-are-rethinking-building-space/811839/)). Aggregated posture, call and computer-work signals tell a facilities team whether it needs phone booths, focus rooms or collaboration space.
5. **It can publish honest numbers per camera angle** in a market where nobody does.

It starts behind on everything else. "Camera" is the scare word the whole sensor category sells against. Density warns that "legal teams dread third-party cameras" and tells buyers to ask "Can you show me exactly what your sensor sees?" ([Density](https://density.io/resources/privacy-and-occupancy-sensors-3-practical-realities-to-face)). Butlr pitches its non-camera sensors to German buyers as facing fewer works-council and DPIA hurdles ([Butlr](https://www.butlr.com/articles/2026-office-occupancy-sensors-germany-butlr-privacy-first-guide-3694477e)). Roomlog has none of the paperwork that answers this objection: no certification, no data-processing agreement (DPA), no penetration test. It also lacks the enterprise basics: an API or webhooks, heatmaps, alerts, SSO and multi-site support. And it has no licence:

- The repository has no LICENSE file.
- The Ultralytics library that runs YOLO11 declares **AGPL-3.0** in its package metadata (version 8.4.212 in the project environment).
- `fetch_mm_office.py` records that MM-Office, used to tune and score the rules, is for **non-commercial research use**.

These three facts block a commercial sale before any missing feature does.

## The law splits Roomlog into a safe product and a regulated one

Nothing in EU, UK or US law stops an office from counting how many people use a room. The law regulates observing identifiable workers. The closer a feature gets to a named person, a biometric template, or a guess about how someone feels, the more obligations stack up. This section is a research synthesis, not legal advice. A privacy lawyer in each launch market should confirm it.

### EU: GDPR and national rules

Under the GDPR, Roomlog's per-video track numbers are very likely still personal data. In a small office, a track that sits at "desk 3" all day points to a known colleague. Research also shows that skeleton sequences alone allow **about 80% re-identification and 87% gender inference** ([arXiv 2111.15129](https://arxiv.org/abs/2111.15129)). So the defensible claim is "pseudonymous, no identity stored, no biometric template", never "anonymous". By the EDPB's own reasoning, pose keypoints sort people into categories rather than uniquely identify them, so they fall outside GDPR Article 9 (special-category data). The processing is still employee monitoring. The EDPB ([Guidelines 3/2019](https://www.edpb.europa.eu/sites/default/files/files/file1/edpb_guidelines_201903_video_devices_en_0.pdf)) says three things that matter here:

- Employers "should not rely on consent", because of the power imbalance with employees.
- Footage should be erased "after a few days", with extra justification needed beyond 72 hours.
- Functions "provided, but not necessary, must be deactivated". This one becomes a product requirement.

France's CNIL goes further ([CNIL](https://www.cnil.fr/fr/la-videosurveillance-videoprotection-au-travail)). Cameras must not film employees at their workstation except in special circumstances, and must never cover break areas or toilets. The works council (CSE) must be consulted before installation, and data should in principle be kept no longer than a month. The CNIL fined a real-estate firm €40,000 for cameras that continuously captured staff image and sound, including in break areas ([CNIL](https://www.cnil.fr/fr/surveillance-excessive-des-salaries-sanction-de-40-000-euros-entreprise-secteur-immobilier)). The Amazon France Logistique case shows where the firm line sits. The CNIL fined Amazon €32m over productivity indicators taken from warehouse scanners. In December 2025 the Conseil d'État cut the fine to €15m and found the indicators themselves proportionate, but it **upheld the breach for keeping every per-worker indicator for 31 days** ([ppc.land](https://ppc.land/france-slashes-amazons-gdpr-fine-from-eu32m-to-eu15m-over-warehouse-monitoring/)).

Collective consent is what actually slows deals:

- **Germany:** works councils have co-determination rights over any technical device that is objectively capable of monitoring behaviour or performance (§ 87(1) no. 6 BetrVG).
- **Netherlands:** works councils have a consent right over systems that can monitor attendance, behaviour or performance (WOR art. 27).
- **Italy:** installing audiovisual equipment that could monitor workers requires a union agreement or labour-inspectorate authorisation, and individual consent cannot replace it.
- **France:** the CSE must be consulted.

Sources: [Eurofound](https://apps.eurofound.europa.eu/legislationdb/employee-monitoring-and-surveillance/germany); [Law & More](https://lawandmore.eu/biometric-data-gdpr-compliance/); [Edotto](https://edotto.com/articolo/videosorveglianza-necessario-laccordo-sindacale).

The test is what the system could monitor, not what it outputs. So even an occupancy-only Roomlog will usually go before the works council in those four countries. A ready-made works-council briefing and model works agreement is therefore a sales tool, not a legal extra.

Biometric attendance is the most-fined pattern in Europe:

- **Italy:** the Garante treats face-recognition attendance as de facto prohibited and has fined employers up to €120,000 each, most recently in February 2026 ([International Employment Lawyer](https://internationalemploymentlawyer.com/news/italys-privacy-watchdog-puts-biometrics-spotlight); [regulations.ai](https://regulations.ai/enforcement/enf-italy-depacsocietacoop-20260226)).
- **Netherlands:** the data-protection authority fined a company **€725,000** for fingerprint time registration ([Security Management](https://www.securitymanagement.nl/bedrijf-krijgt-boete-voor-gebruik-vingerafdrukken-personeel/)).
- **Germany:** detailed profiles of employees cost H&M **€35.3m** in Hamburg ([EDPB](https://www.edpb.europa.eu/news/national-news/2020/hamburg-commissioner-fines-hm-353-million-euro-data-protection-violations_et)).

### EU AI Act

The EU AI Act adds two hard lines.

**First, emotion inference at work is banned.** Since **2 February 2025, AI that infers the emotions of people at work has been prohibited**, with fines up to €35m or 7% of global turnover ([AI Act Art. 99](https://artificialintelligenceact.eu/article/99/); [Lewis Silkin](https://www.lewissilkin.com/en/insights/2025/02/17/understanding-the-eu-ai-acts-prohibited-practices-key-workplace-and-advertising-102k011)). Recital 18 keeps "the mere detection of readily apparent expressions, gestures or movements" outside the ban unless they are used to infer emotions ([Recital 18](https://artificialintelligenceact.eu/recital/18/)). So "sitting", "standing" and "holding a phone" are safe labels, while "focused", "disengaged" or "stressed" are not. The AI Act's definition of biometric data covers behavioural characteristics and does not require unique identification, so inferences drawn from posture fall inside it ([Art. 3](https://artificialintelligenceact.eu/article/3/)).

**Second, worker monitoring is high-risk.** Annex III point 4(b) covers systems that "monitor and evaluate the performance and behaviour" of workers. These are **high-risk, with obligations applying from 2 December 2027**, after the Digital Omnibus (Regulation (EU) 2026/1744) moved the date ([Annex III](https://artificialintelligenceact.eu/annex/3/); [AI Act Explorer](https://artificialintelligenceact.eu/ai-act-explorer/digital-omnibus/)). Per-person activity logs delivered to an employer very likely qualify. Tracking individuals counts as profiling, so the Article 6(3) exemption is likely unavailable ([Art. 6](https://artificialintelligenceact.eu/article/6/)). Roomlog, as the provider, would then need:

- a risk-management system and technical documentation
- logging and a design for human oversight
- published accuracy figures
- a quality-management system
- a conformity assessment, CE marking and registration in the EU database

Its customers would have to inform workers' representatives and keep the logs for at least six months ([Art. 26](https://artificialintelligenceact.eu/article/26/)). Releasing the code as open source would not avoid these rules. Anonymous room-level counting with no per-person output is very likely not high-risk at all. That is the strongest legal argument for making occupancy the core product.

### United States

In the US the risk concentrates on biometrics:

- **Illinois (BIPA):** damages are still **$1,000 (negligent) or $5,000 (reckless) per person** after the 2024 amendment, which limits recovery to once per person instead of once per scan. In April 2026 the Seventh Circuit held that this limit applies retroactively ([Sidley](https://datamatters.sidley.com/2026/04/08/seventh-circuit-limits-potential-damages-under-bipa-holds-2024-amendment-applies-retroactively/)).
- **Texas:** the state used its biometric statute (CUBI) to win **$1.375bn from Google** in 2025 ([Texas AG](https://texasattorneygeneral.gov/news/releases/attorney-general-ken-paxton-secures-historic-1375-billion-settlement-google-related-texans-data)).
- **Colorado:** HB24-1130 has covered employee biometrics since 1 July 2025 ([Paul Hastings](https://www.paulhastings.com/insights/ph-privacy/colorado-imposes-new-privacy-requirements-on-organizations-collecting-biometric-identifiers-and-data)).

Roomlog stays outside these laws as long as it never computes or stores face geometry. In practice, face blur must find a face and blur it without ever building a template.

Notice laws apply whatever the system does. New York requires written notice of electronic monitoring on hire, an acknowledgment from the employee, and a posted notice. Connecticut and Delaware require prior notice ([Morrison Foerster](https://www.mofo.com/resources/insights/211115-new-york-enacts-employee-monitoring-notification-law); [Pullman & Comley](https://pullcom.com/working-together/user-beware-new-york-state-joins-connecticut-in-requiring-employers)).

California's workplace-surveillance law (AB 1331) takes effect on 1 January 2027. Its final scope, possibly narrowed to bathrooms, is unconfirmed ([CalMatters](https://calmatters.digitaldemocracy.org/bills/ca_202520260ab1331)). From the same date, the CCPA rules on automated decision-making apply if activity data feeds employment decisions ([Covington](https://www.insideprivacy.com/artificial-intelligence/navigating-californias-new-and-emerging-ai-employment-regulations/)). Illinois HB 3773, Colorado SB 26-189 and NYC Local Law 144 also target decisions about people, not counting ([Barnes & Thornburg](https://laborandemployment.btlaw.com/post/102m1fu/several-state-ai-laws-set-to-go-into-effect-in-2026-despite-federal-governments)). The NLRB withdrew its general counsel's anti-surveillance guidance in February 2025, but watching employees' protected concerted activity can still be an unfair labour practice ([NLRB](https://www.nlrb.gov/news-outreach/news-story/gc-25-05-rescission-of-certain-general-counsel-memoranda)).

### United Kingdom and other markets

The UK has no AI Act. The ICO's 2023 guidance on monitoring workers expects a DPIA, clear notice and less intrusive alternatives. In February 2024 its enforcement notices forced Serco Leisure and seven trusts to stop face and fingerprint attendance checks for **more than 2,000 employees at 38 sites**, because cards and fobs would do the job ([ICO](https://ico.org.uk/about-the-ico/media-centre/news-and-blogs/2024/02/ico-orders-serco-leisure-to-stop-using-facial-recognition-technology/)). The guidance is under review after the Data (Use and Access) Act 2025; no relaxation was found ([ICO guidance](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/employment/monitoring-workers/)). In Australia, New South Wales already requires 14 days' written notice and visible signs before workplace camera surveillance, and Victoria has promised the country's toughest rules, depending on its November 2026 election ([NSW legislation](https://legislation.nsw.gov.au/view/whole/html/inforce/2024-07-01/act-2005-047); [Victorian Government](https://www.vic.gov.au/workplace-surveillance)).

### Feature-by-feature legal map

| Feature | EU (GDPR, AI Act, national labour law) | UK | US | Verdict |
|---|---|---|---|---|
| Room and zone occupancy, aggregated | Legitimate interest, notice, DPIA likely; works council in DE, NL, IT and FR because the camera *could* monitor; not AI Act high-risk | Notice; DPIA recommended | NY, CT and DE notice laws arguably apply; low risk | **Low**: the core product |
| Per-track activity events (posture, sit/stand, dwell, enter/exit) | Pseudonymous personal data; DPIA; works council; short retention; Annex III 4(b) high-risk from 2 Dec 2027 if delivered as worker monitoring | DPIA; notice | Notice laws; low litigation risk without biometrics | **Guarded**: aggregate by default |
| Phone use, calls, computer work | CNIL: no continuous filming of workers at desks; Italy needs a union agreement or inspectorate authorisation; 4(b) high-risk; must never infer emotion or intent | DPIA; high-risk if it feeds discipline | Notice laws; California rules on automated decisions (2027) and Illinois HB 3773 apply if used in decisions | **Guarded**: opt-in, aggregate only |
| Named check-in by badge, QR code, Wi-Fi or calendar (no face) | Attendance monitoring: DPIA; Dutch works-council consent covers attendance systems; 4(b) if used to evaluate people | DPIA | Notice laws; automated-decision rules if used in decisions | **Guarded**: later, led by HR |
| Face-recognition check-in | Article 9 biometrics; consent rarely valid; Italy treats it as de facto prohibited; €725k Dutch fingerprint fine; a non-biometric alternative must be offered | Serco: unlawful where cards or fobs suffice | BIPA $1,000/$5,000 per person; Texas CUBI; Colorado HB24-1130 | **High**: do not build as a default |
| Per-person productivity scores | H&M €35.3m; GDPR Art. 22; 4(b) high-risk with profiling | High-risk under ICO guidance | California automated-decision rules (2027); Colorado SB 26-189; NYC LL 144 if used for promotion | **Do not build** |
| Emotion, engagement, stress or focus inference | Banned at work since 2 Feb 2025 | Very hard to justify | Reputational damage; Texas TRAIGA | **Do not build** |
| Re-identifying people across cameras by appearance | Persistent profiles; may become biometric identification | DPIA | Biometric risk if templates are kept | **Avoid**: de-duplicate by floor geometry instead |
| Keeping video | None by default; if kept, a few days, with justification beyond 72 h; CNIL ≤1 month | Retention schedule | Litigation-hold expectations | Keep "no video" as the default; incident clips expire automatically |
| Face blur | Privacy by design (EDPB para. 129) | Good practice | Build no face template, to stay outside BIPA | On by default whenever frames are shown or stored |
| Evacuation headcount | Safety purpose, aggregate | Same | Same | **Low**, but never the official muster record |

The product consequence is a split into two parts:

- **Space mode:** room, zone and desk occupancy, door counts and heatmaps, with no per-track output and a five-person minimum for any breakdown. It is lawful everywhere with notice and sits outside the AI Act's high-risk list.
- **Activity module:** per-track posture, phone, call and computer-work events. It can be sold only with a DPIA, agreement from worker representatives and short retention, and it needs AI Act conformity work before EU sales continue past 2 December 2027.

Naming matters as much as design. "Phone-booth demand" and "share of seated time" describe the space. "Focus score" and "engagement" invite the emotion-recognition reading.

## Buyers pay for the gap between the average day and the busiest one

Offices are fuller on their busiest days than at any point since 2020, yet still half-empty on average. CBRE measured **53% average global utilisation in 2025, up from 38% in 2024, against a typical 65% target**. **Peak use averaged 80%**, and global occupancy reached 111%, meaning more people are assigned than there are seats ([Facilities Dive](https://www.facilitiesdive.com/news/all-eyes-on-utilization-how-cre-leaders-are-rethinking-building-space/811839/); [Facilities Dive](https://www.facilitiesdive.com/news/peak-office-use-hits-80-topping-pre-pandemic-levels-cbre/825790/)). Most organisations now plan for **1.01–1.49 employees per seat**, and over three-quarters set that ratio from utilisation data. JLL found global utilisation of 54%, but only **7% of organisations rate their occupancy data collection as excellent** ([JLL](https://www.jll.com/en-uk/newsroom/the-evolving-workplace-prioritizes-experience-while-optimizing-space.html)). The buying question has therefore moved from "is the office empty?" to "is it sized for the busiest day, and which zones fill up, and when?" A weekday-by-hour occupancy report answers exactly that.

Every dollar figure in this market is published by a vendor and unaudited, but the pattern is consistent: data first, then a lease decision.

- **Density, e-commerce client:** found **26–45% of desks unused** on any given day. It saved **$1.02M a year in one building against a $137k annual subscription (7.4×)** and added 18% capacity without leasing new floors, after a nine-month installation ([Density](https://www.density.io/resources/how-density-helped-a-top-e-commerce-company-save-1m-a-year)).
- **Density, telecom client:** closed three of seven floors. Desks used for at least an hour a day rose from 20% to 50%, and peak attendance held at about 301 before and 307 after ([Density](https://density.io/resources/less-is-more-a-success-story-on-downsizing-office-space)).
- **VergeSense, Fresenius:** **$60M of cost avoidance over ten years** after one building averaged 20% utilisation ([CaseStudies.com](https://www.casestudies.com/company/vergesense1/case-study/fresenius-medical-care-saves-60m-with-vergesense)).
- **VergeSense, a bank:** a **50% cut in cleaning costs, $2M a year**, at its New York office ([VergeSense](https://www.vergesense.com/customers/case-studies/global-investment-bank)).

Smaller stories fit smaller sites. Meeting-room no-shows commonly run at **20–40% of bookings**, and the target once rooms release automatically is under 10% ([Worklytics](https://www.worklytics.co/resources/7-kpi-driven-tactics-cut-meeting-room-no-show-rates-below-10-percent)). PNNL simulations show that heating and ventilation controlled by occupancy counts save **13–23% of whole-building energy** ([PNNL](https://www.pnnl.gov/publications/energy-savings-occupancy-based-controls-office-buildings)). Those savings appear only when the counts actually drive the building management system. Without that integration, Roomlog can claim only that it supplies the data.

For the founders and managers Roomlog targets, the ceiling on savings is the rent the data can move. Take an illustrative 60-desk team in a London serviced office at the average **£624 per desk per month** ([Flexi Offices](https://www.flexioffices.co.uk/blog/serviced-office-cost-london)). If its busiest day needs 42 desks, it pays about £135,000 a year for 18 desks it never fills. In New York, flexible desks average **$778 per month** ([Hubble](https://hubblehq.com/blog/private-office-costs-new-york-city-boroughs)). Flexible and short leases let a customer act on that number at the next renewal rather than in five years. That is why the busiest-day report, not the activity log, is the feature that pays for itself. The same logic shows the limit: a small single-site office has far less to save than a portfolio owner. Pricing must stay low, and the pilot must end with a figure the customer can check.

Each deal has a sponsor in facilities, real estate or operations, and four people who can stop it ([Butlr](https://www.butlr.com/blog/how-to-build-a-business-case-for-occupancy-sensors)):

- **IT:** network, security and API access.
- **Legal and compliance:** privacy.
- **HR:** what employees are told.
- **CFO:** a one-page business case.

The standard proof is a **90-day pilot on one or two floors**, ending in a go/no-go readout. Security reviews ask for SOC 2 Type II or ISO 27001, a third-party penetration test, a DPA, a retention policy and the patching cadence ([Butlr playbook](https://www.butlr.com/articles/intelligent-building-occupancy-sensing-privacy-first-playbook-2025)). Privacy is the most common blocker: 92% cite it in a survey Butlr commissioned, and cameras attract the strongest form of the objection. Buyers distrust occupancy measurement in general. One academic evaluation found **no standard method for testing occupancy-sensor accuracy, and measured 62.4–76.4% overall accuracy** across the systems it tested ([MSU](https://d.lib.msu.edu/etd/50526/FULL_TEXT/view)). The strongest closing artefact a small vendor can offer is a pilot readout that puts the customer's own manual counts next to Roomlog's, using a kit the customer runs.

Each buyer hears a different promise:

- **CFO:** the **cost per occupied desk** and the **space paid for but unused at peak**.
- **CEO or founder:** **whether the office is sized for the busiest day**, and whether the hybrid policy is working. 69% of firms now measure policy compliance, up from 45% ([CBRE](https://www.cbre.com/press-releases/employees-and-employers-closer-to-being-on-the-same-page-about-in-office-work)).
- **Facilities:** **rooms booked but empty**, and **cleaning only where people were**.
- **Team managers:** **which rooms and days their team actually uses**.

Anything that reads as scoring people backfires:

- Microsoft removed user names and per-person data from Productivity Score within weeks of the 2020 backlash ([GeekWire](https://www.geekwire.com/2020/microsoft-will-remove-user-names-productivity-score-feature-privacy-backlash/)). Its Viva Insights now hides any manager view that covers fewer than five people ([Microsoft Learn](https://learn.microsoft.com/en-us/viva/insights/privacy/privacy-considerations)).
- The APA found that **56% of monitored workers feel tense or stressed, against 40% of unmonitored workers** ([APA](https://www.apa.org/pubs/reports/work-in-america/2023-work-america-ai-monitoring)).
- A survey sponsored by a privacy vendor found that 49% of US workers would consider quitting if surveillance increased ([ExpressVPN](https://www.expressvpn.com/blog/us-workers-quit-workplace-surveillance-survey/)).

Roomlog's activity signals earn their place only as evidence about the space, for example "calls fill a fifth of seated hours in the open area, so add phone booths". That framing also fits CBRE's finding that shared support space in the Americas grew 35% between 2021 and 2025 ([Facilities Dive](https://www.facilitiesdive.com/news/peak-office-use-hits-80-topping-pre-pandemic-levels-cbre/825790/)).

### Price below camera licences, and include what others charge extra for

The market charges once for hardware and then a software subscription, and few vendors publish list prices. Roomlog's advantage is built in: it removes the hardware and installation costs that dominate sensor quotes, so it can undercut on total cost while still charging for software.

| What buyers compare against | Published price |
|---|---|
| Density Waffle room/desk sensor | $279 hardware; $8 per room or $2.50 per desk per month, billed annually ([Density](https://density.io/pricing)) |
| Density enterprise open area (2024 quote) | $0.99/sq ft/yr software + $299/sensor + about $2,200/unit third-party install, or $350–450 installed by Density ([Density](https://density.io/pricing/cab2024)) |
| Basking (software on existing Wi-Fi and badge data) | From $1.50/m²/yr; $2,500/site/yr minimum; SSO, SOC 2 Type 2 and EU data residency in every plan ([Basking](https://basking.io/pricing/)) |
| Occuspace (BLE and Wi-Fi scanning) | About $0.12–0.20/sq ft/yr ([Occuspace](https://web.occuspace.io)) |
| Camera-platform licences | Rhombus $149–199 per camera per year; Verkada about $249 (third-party figures) ([Get Safe and Sound](https://getsafeandsound.com/blog/rhombus-pricing/); [Spot AI](https://www.spot.ai/blog/verkada-pricing-2026)) |
| Workplace apps | Envoy $5 per bookable resource per month, Visitors $362 per location per month; hybrid-attendance apps $2.50–5 per user per month ([Envoy](https://envoy.com/pricing); [Capterra](https://www.capterra.com/p/240855/Officely/pricing/)) |
| Bossware | About $4–25 per user per month ([employee-monitoring.net](https://employee-monitoring.net/compare/employee-monitoring-software-pricing-guide)) |

Three packaging patterns recur:

- Annual billing with discounts for 3–5-year terms (Density gives 5% off for five years).
- Unlimited viewers.
- Security basics included rather than sold as extras: Basking puts SSO, SOC 2 Type 2 and EU data residency in every plan ([Basking](https://basking.io/pricing/)).

Analysis is sold on top. Density charges $250 an hour for advisory work. Basking sells data-strategy engagements from $25,000 and paid "data validation studies". The packaging below follows these patterns. Its prices are this report's proposal, derived from the figures above, not published prices.

| Package | Contents | Suggested price (proposed) | Basis |
|---|---|---|---|
| Paid pilot, 90 days | Camera-angle setup check, on-site counting audit, busiest-day report with the money figure, go/no-go readout | A fixed fee of about one quarter of the first-year subscription, credited if the customer buys | 90-day pilots are standard; Basking credits analysis spend against the subscription |
| Space | Occupancy, desk and room utilisation, heatmaps, anonymous check-in/out, reports, alerts, API and webhooks, SSO, unlimited viewers | $8–12 per camera per month, with a site minimum of about $1,500–2,500 per year | Below the Rhombus and Verkada camera licences; no hardware or installation cost; Basking's minimum as reference |
| Activity add-on | Posture, phone-booth demand and computer-work share as aggregates; compliance pack; works-council materials | +30% on Space | Mirrors Basking's Pro tier at Starter +30% |
| Enterprise / multi-site | Portfolio console, SCIM, validation study, priority support, AI Act kit for customers | Custom; support at about 15% of subscription; validation studies as paid services | Basking Premier support at 15%; Density advisory at $250/hour |

At $8–12 per camera per month, Roomlog costs less per desk than Density's $2.50 per desk per month whenever one camera covers more than five desks. That works out to $96–144 a year per camera, below the Rhombus and Verkada licences buyers already know. One licensing question shapes the business model. Because the Ultralytics library is AGPL-3.0, there are two coherent options:

- An open, self-hosted core under the AGPL, with paid enterprise features and support.
- A closed product, which needs an Ultralytics Enterprise licence.

Which one fits is a question for a licensing lawyer. No source found shows the open-core model succeeding in occupancy analytics specifically.

## Credible numbers beat big numbers

Buyers have been taught to expect 95–99% for doorway counting and roughly 90–99% for presence detection. The credible vendors qualify every figure:

- Density says "accuracy isn't a single number" and defines a metric for each task.
- Axis gives a **95% on-site check target** rather than a lab claim ([Axis manual](https://www.manualslib.com/manual/2357351/Axis-P8815-2.html?page=18)).
- FootfallCam's sample audit certifies 100% accuracy from 30 people ([FootfallCam](https://www.footfallcam.com/it/Content/data/documents/Download-Page/Guide/Sample-Accuracy-Audit-Report.pdf)).

No independent audit of any people-counting claim was found. A small vendor cannot win a contest of headline percentages. It can win on how it measures.

### Today's scores are research results and must be labelled as such

Roomlog's published scores come from detecting events in MEVA's wide-angle surveillance video and in MM-Office's low-resolution office recordings. Both are harder, and different, tasks from counting people at a dedicated doorway, so these scores should never share a chart with vendor doorway claims. Some samples are also too small to support a public claim. Calls were found 7 times out of 40, with 10 false alarms. That is a recall of 0.175, and its 95% confidence interval runs from about 0.09 to 0.32, so the true recall could be anywhere from about 1 in 11 to 1 in 3. The skeleton model also generalises poorly: its F1 drops to 0.276–0.357 when it is trained on one MEVA room and tested on the other (`web/src/data/facts.ts`). A buyer's office will expose exactly that gap.

| Capability | Today | Why buyers can't use it as a figure | Published reference point | Next public target |
|---|---|---|---|---|
| Sit-down / stand-up events | F1 0.287 (rules + seats), 0.447 (skeleton model, unseen clips); MEVA, 267 labelled | Event detection on wide-angle video | Rule-based sitting recall 0.63 on industrial CCTV ([UniMAP](https://ejournal.unimap.edu.my/index.php/ijaris/article/download/3181/1732/15058)); 93% posture accuracy in a controlled office study ([IJAI](https://ijai.iaescore.com/index.php/IJAI/article/view/27364)) | ≥0.60 on MEVA with a stated ±2 s tolerance; ≥0.80 on a self-recorded front/side office set |
| Door enter / exit | F1 0.356 / 0.433 with marked doors (0.092 / 0.067 using the frame edge); MEVA | Wide-angle event detection, not doorway counting | Vendor doorway claims of 95–99%; Axis 95% on-site check | ≥95% daily count accuracy on a doorway camera, mean absolute error ≤1 person per 15-minute window, drift <5% per day; MEVA F1 ≥0.55 |
| Phone use | F1 0.515 with wrist rules (0.524 when a hand is also detected), 241 / 157 false alarms; MEVA, 469 labelled | People are small in a wide-angle view | FPI-Det F1 0.875 on close-up images; factory CCTV precision 0.96, recall 0.64 | ≥0.65 on MEVA; precision ≥0.85 at recall ≥0.65 on a front/side office set |
| Phone calls | 7 of 40 found, 10 false alarms (precision 0.41, F1 about 0.25) | Too few positive examples to claim anything | No vendor publishes call metrics | Label "experimental" until ≥200 positive examples; then recall ≥0.5 at ≤1 false alarm per hour |
| MM-Office, four events | Held-out F1 0.265 (precision 0.211, recall 0.356) | Licensed for non-commercial research | Papers report mAP, not F1 ([arXiv 2404.08264](https://arxiv.org/pdf/2404.08264)) | Keep as a research score with a confidence interval; keep it out of sales material |
| Throughput | About 75 fps on a Kaggle T4 (352 videos in 136 minutes) | The Python pipeline limits speed, not the model | About 1.8 ms per frame for a nano pose model on a T4 with TensorRT ([Ultralytics](https://docs.ultralytics.com/tasks/pose/)) | End-to-end fps per stream published on three named machines |
| Not yet measured | Durations, per-person accuracy, tracking quality (IDF1), live webcam fps | None | Density's "time within tolerance"; ByteTrack IDF1 about 0.73–0.77 on MOT17 | Measure before claiming |

The method to publish has seven parts, adapted from NIST's ActEV evaluations, Density's tolerance metrics and Ariadne's doorway test:

1. **Test sets.** The public sets (MEVA, MM-Office) stay frozen. Add self-recorded office scenes for each camera angle (front, side and overhead), labelled by two annotators, and report how often they agree.
2. **Events** (sit-down, stand-up, enter, exit, phone use, call). Report precision, recall and F1 with a stated time tolerance, plus **false alarms per hour** and recall at a fixed false-alarm rate. This mirrors ActEV, which scores missed detections at 0.1 false alarms per minute of video ([ActEV](https://actev.nist.gov/SRL)).
3. **States** (sitting, standing, at desk, computer work). Report a confusion matrix per class and the error in measured duration per person per session, in Density's style.
4. **Counting.** Follow the Ariadne protocol: two independent observers, four hours covering quiet and peak times, and sixteen 15-minute windows. Report the signed and absolute error per window, the range, and the daily drift for counts built from entries and exits ([Ariadne](https://www.ariadne.inc/resources/blogs/people-counter-accuracy-test-methodology/)).
5. **Tracking.** Report IDF1, HOTA and ID switches per person-hour, because every duration depends on keeping the same identity for a person. ByteTrack scores about 0.73–0.77 IDF1 on the MOT17 benchmark ([ByteTrack](https://arxiv.org/abs/2110.06864); [Roboflow trackers](https://trackers.roboflow.com/latest/evaluations/results/)).
6. **Uncertainty.** Every number carries its sample size and a 95% confidence interval: Wilson intervals for proportions and stratified bootstrap intervals for F1. On test sets of about 80 items, the F1 interval can be 0.10–0.49 wide ([arXiv 2608.16039](https://arxiv.org/pdf/2608.16039)). Break every number down by camera angle and list the failure cases.
7. **Speed.** Publish the time from event to dashboard (median and 95th percentile) and the end-to-end fps per stream on named hardware.

### Phone detection lives or dies on camera angle

Phone detection is where buyers will test Roomlog hardest, and the evidence says camera angle decides the outcome:

- **Close-up images:** FPI-Det's YOLO11 models reach a phone detection score (AP50) of about 91, and a rule that requires both a face and a phone scores **F1 0.875** ([FPI-Det](https://arxiv.org/html/2509.09111v1)).
- **Factory CCTV from varied angles:** a detector plus classifier reached **96% precision but only 64% recall**, with false alarms from wallets and remote controls ([Frontiers](https://www.frontiersin.org/journals/computer-science/articles/10.3389/fcomp.2025.1535775/full)).
- **A permissive industrial system:** flipped the trade-off to 94.7% recall at 0.367 precision ([Burhanuddin](https://burhanuddin6.github.io/blogsite/posts/real-time-mobile-usage-detection-in-industrial-settings)).
- **A fleet-camera vendor:** lists its main errors as hands held in a calling pose without a phone, dark phones, and differences between camera mountings ([LightMetrics](https://www.lightmetrics.ai/resources/blogs/the-road-to-99-precision-overcoming-challenges-in-cell-phone-detection-accuracy)).

The upgrade path has four layers:

1. Run the phone detector on high-resolution crops around each tracked person's hands and head. Slicing images this way added 5–15 AP on small objects ([SAHI](https://arxiv.org/abs/2202.06934)).
2. Require the hand to be touching the object, not just near the wrist, as the 100DOH detector models it ([arXiv 2006.06669](https://arxiv.org/abs/2006.06669)).
3. Require the phone state to last several seconds.
4. Combine a second view where two cameras see the same desk. Multi-view models consistently beat single views in in-car studies ([MIFI](https://arxiv.org/pdf/2401.14115)).

Angle sets the ceiling. Side and front-oblique views at desk height are the only ones where a phone in the hand or at the ear is reliably visible. Ceiling views hide the phone under the head and hands, and no public overhead dataset covers phones ([RAPiD-T](https://vip.bu.edu/projects/vsns/cossy/fisheye/rapid-t)). Back views hide it entirely. A close webcam that never sees the wrists cannot trigger Roomlog's phone or call rules at all. The honest product grades each camera in a setup check, publishes results per angle, and marks back and overhead views as "not supported".

### Reliability means knowing when the system is blind

In camera analytics, reliability is defined less by an accuracy figure than by health monitoring. Uptime only proves a camera is connected. Mature products check that the image is usable and flag cameras that are covered, out of focus, moved, blinded or disconnected ([VMukti](https://www.vmukti.com/answers/what-is-camera-tampering-detection-in-video-surveillance); [Axis Image Health](https://www.jdsecurity.com.au/wp-content/uploads/2026/04/axis-image-health-analytics-datasheet.pdf)). Verkada now ships a dashboard for device uptime and bandwidth ([Verkada](https://www.verkada.com/updates/october-2025-product-updates/)). For Roomlog the requirements follow directly:

- **Per-camera status:** a heartbeat and live fps on the dashboard.
- **Health alerts:** when a stream drops, fps falls below a floor, the image goes dark or moves, or the person detector sees nobody for an implausibly long time during working hours.
- **A downtime log**, so reports show gaps instead of zero occupancy.
- **A nightly reset** of counts built from entries and exits, to cap drift, as Spacewell does with Xovis counters ([Spacewell](https://spacewell.atlassian.net/wiki/x/EQBiMw)).
- **Versioned models** that ship with their evaluation scores and can be rolled back.
- **Offline operation**, with an evacuation view that needs no login. Reviewers single out this feature in SwipedOn ([Archie](https://archieapp.co/blog/swipedon-vs-envoy/)).
- **Published end-to-end throughput.**

That last item needs work. Roomlog's ~75 fps on a Kaggle T4 compares with about 1.8 ms per frame for a nano pose model under TensorRT on the same GPU, so the Python pipeline, not the model, is the bottleneck. A Jetson Orin Nano Super user saw the same pattern, getting only about 20 fps end-to-end from a model that runs inference in under 5 ms ([NVIDIA forum](https://forums.developer.nvidia.com/t/low-performance-jetson-orin-nano-super/318862)). NVIDIA's DeepStream reference app handles 8–13 streams of 1080p video at 30 fps on an Orin Nano ([NVIDIA](https://archive.docs.nvidia.com/metropolis/deepstream/7.1/text/DS_Performance.html)), while a Raspberry Pi 5 runs YOLO11n at under 7 fps on its CPU ([Ultralytics](https://docs.ultralytics.com/guides/raspberry-pi/)). Buyers need Roomlog's own measured number of cameras per box, on hardware they can buy.

## The roadmap: now, next, later and never

The phases below are ordered by what blocks revenue:

- **Now (0–3 months):** makes Roomlog legal to sell and safe to pilot. Items 1–3 block any sale.
- **Next (3–9 months):** adds what the first ten paying sites will ask for in their pilot readout.
- **Later (9–24 months):** builds enterprise and multi-site capability, and gets the activity module ready for the AI Act before 2 December 2027.

Legal status uses four grades:

- **Low:** lawful in the EU, UK and US with notice, signs, a DPIA where national lists require one, and information for the works council.
- **Guarded:** lawful only with a DPIA, a works-council or union agreement in Germany, the Netherlands, Italy and France, opt-in per site, aggregate reporting and short retention. Likely AI Act high-risk if delivered per person after 2 December 2027.
- **High:** identity or biometric processing, with exposure to lawsuits or enforcement.
- **Do not build:** banned, or near-certain to draw enforcement and backlash.

Targets that name a vendor specification or paper are anchored to it. Targets marked "proposed" are this report's judgement where no public standard exists.

### Now (0–3 months): make it legal to sell and easy to trust

| # | Feature | Why it matters | Impresses | Legal status | Metric to publish → credible target |
|---|---|---|---|---|---|
| 1 | **A commercial licence and cleared dependencies.** Choose a licence; either ship under AGPL terms or buy an Ultralytics Enterprise licence; re-tune and re-score the rules on data cleared for commercial use, or get MM-Office's permission | No buyer can sign without it; procurement checks licences first | IT, legal, procurement | Blocks sales today: AGPL-3.0 dependency, non-commercial dataset, no LICENSE file | A software bill of materials (SBOM) listing each component's licence → 100% of shipped components cleared for commercial use |
| 2 | **Privacy switches, off by default.** Every analytic switchable per camera and per zone; phone, call and computer-work detection off by default; masks for kitchens, break rooms, toilets and lactation rooms; an "occupancy only" mode with no per-track output | The EDPB says unnecessary functions must be switched off; the CNIL and California's AB 1331 restrict filming in off-duty areas | DPO, works council, HR, employees | Low; this is the safeguard itself | Masked-zone test → 0 events logged inside masks; 100% of analytics can be switched individually |
| 3 | **Minimum group size and retention defaults.** Hide any breakdown covering fewer than 5 people; roll per-track rows into hourly aggregates after 72 h (configurable and logged); no video by default | Amazon's 31-day retention of per-worker indicators was the breach that survived appeal; Microsoft Viva's floor of 5 is the accepted precedent | DPO, works council, HR | Low | Retention audit → 0 per-track rows older than the window; 0 charts below the group-size floor |
| 4 | **Zone occupancy, dwell time and floor heatmaps**, built from existing tracks | Standard at Density, Basking, Axis and Verkada; nearly free, since Roomlog already tracks each person's position | Facilities, office manager, CEO | Low (aggregate) | Density-style time within tolerance (exact for 1–3 people, ±1 for 4–7, ±2 for 8+) → ≥90% of minutes; position error after floor calibration ≤0.5 m (proposed; XY Sense claims under 1 ft, Wi-Fi about 5 m) |
| 5 | **Desk and room utilisation.** Occupied or vacant per minute; % of desks used ≥1 h a day; people per booking against room capacity | The metric behind Density's telecom case that closed three of seven floors; beats under-desk sensors' 5–10 min delay and Density's 3+ cap | CFO, facilities, CEO | Low for shared rooms and hot desks; Guarded for assigned desks, where a desk is a person | Rooms occupied/vacant correct ≥99% of minutes (Density room spec); desk-minutes correct ≥95% (above PIR's ~92% per [VergeSense](https://www.vergesense.com/blog/the-ultimate-guide-to-workplace-sensors)); time from sitting down to "occupied" <60 s |
| 6 | **Busiest-day sizing report with a money figure.** Average vs peak by weekday and hour; weekday variance; people per seat at peak; seats needed; utilisation against a 65% target; unused seat-hours × cost per desk; return on cost; a note on data coverage; scheduled PDF and email digest | This is the decision buyers pay for; the best case studies end in one dollar figure and a return multiple | CEO, founder, CFO | Low | Every report states its coverage (≥95% of working hours analysed) and the site's measured counting error |
| 7 | **Anonymous check-in and check-out.** Entries and exits per door per hour and day; peak headcount; spread of visit lengths; headcount against a hybrid-policy target | 69% of firms measure attendance against policy; this answers "is the office used as planned?" without identifying anyone | CEO, founder, facilities, HR (as aggregates) | Low as aggregates; Guarded if individual visit durations are shown | Ariadne-style doorway audit → ≥95% daily count accuracy (Axis on-site target), mean absolute error ≤1 person per 15-minute window, end-of-day drift <5% (Density entry spec) |
| 8 | **Camera health and blind-spot reporting.** Heartbeat, live fps, dropped frames, alerts for covered, out-of-focus, moved or dark cameras, a downtime log; reports show gaps, never zeros | Reliability in this market is defined by health monitoring; unnoticed gaps corrupt utilisation figures | IT, facilities | Low | Scripted fault test → 100% of unplug, cover and move faults flagged within 60 s; ≥99% of scheduled camera-hours analysed (proposed) |
| 9 | **Webhooks, a REST/JSON API and scheduled CSV exports**, with a statement of what data each integration sends | Envoy includes webhooks even on its free tier; Density bundles its API | IT, facilities operations | Low: counts leave the site, people don't | ≥99.9% webhook delivery with retries; 95th-percentile time from event to webhook <5 s (proposed) |
| 10 | **Local accounts, roles and an audit log.** Admin, viewer and privacy-officer roles; a log of every view and export; HTTPS and encryption at rest | The EDPB lists access control, encryption and audit; needed before SSO | IT, DPO | Low; a required control | 100% of exports logged; 0 open high or critical findings at the first penetration test |
| 11 | **A camera-angle setup check and a "what we store" page.** Grade each camera for counting, posture and phone use; show live the exact rows that are stored | Angle drives accuracy; answers Density's "show me what your sensor sees" | IT, legal, works council, employees | Low | Every published score labelled with its camera angle; share of cameras graded "phone-capable" reported |
| 12 | **Compliance pack.** Prefilled DPIA per feature; legitimate-interest assessment; worker notice; sign templates with CNIL and NSW content; New York §52-c notice and acknowledgment; Connecticut and Delaware notices; works-council briefing and model works agreement; data-flow diagram | Works-council negotiation can delay deployment by months ([PointGrab](https://pointgrab.com/occupancy-sensors-and-privacy-a-gdpr-ready-guide-for-european-workplaces/)); privacy is the top blocker | DPO, HR, works council, legal | Makes lawful deployment possible | Pack covers every jurisdiction where a pilot runs; median days from first meeting to approval tracked and published |
| 13 | **Public accuracy page (v1) and an on-site audit kit.** For each feature: sample size, 95% confidence interval, false alarms per hour, results per angle, failure cases, and "not yet measured" labels; a kit buyers run during their pilot | Only 7% of firms rate their occupancy data as excellent; no vendor publishes like this | IT, CFO, technical evaluators | Low | 100% of headline numbers carry a sample size and confidence interval; customer audits reproduce the published counting accuracy within ±3 points (proposed) |

### Next (3–9 months): win and keep the first paying sites

| # | Feature | Why it matters | Impresses | Legal status | Metric to publish → credible target |
|---|---|---|---|---|---|
| 14 | **Alerts by email, Slack, Teams and webhook.** Room over capacity, presence after hours, camera down, room booked but empty, evacuation headcount. Never alerts about one person being idle or on the phone | Every camera platform sells alerts; deskbird sends capacity alerts ([deskbird](https://www.deskbird.com/integration/workflows-automation)); mustering needs them | Facilities, office manager, IT | Low for space and safety alerts | ≤1 false alert per camera per working day per rule (proposed); 95th-percentile alert delay <10 s |
| 15 | **Calendar and Microsoft Places integration.** Send room presence to the Places workplace sensor API so unused bookings are released automatically; read Google and Outlook bookings for no-show reports | No-shows run at 20–40% of bookings; Places explicitly accepts third-party people-count devices ([AVIXA](https://www.avixa.org/explore/articles/microsoft-places-licensing-change)) | Facilities, team managers, employees | Low (room level) | Room occupied/empty correct at the 10–15 min check ≥98% (proposed); customer's no-show rate trending towards <10% |
| 16 | **Phone use and calls, version 2, aware of camera angle.** High-resolution crops around each person, hand-touching-phone check, a multi-frame persistence rule, a wrist-at-ear cue for calls, two-camera fusion. Output: demand for phone booths per room | No security vendor publishes phone metrics; cropping adds 5–15 AP on small objects | Technical evaluators, facilities planners | Guarded: opt-in, aggregate, DPIA and works council; the CNIL resists filming people at desks; AI Act 4(b) if per person | Precision and recall per angle, with false alarms per hour → MEVA phone F1 from 0.515 to ≥0.65; on a front/side office set, precision ≥0.85 at recall ≥0.65 (between factory CCTV at 0.96/0.64 and FPI-Det's close-up F1 of 0.875); calls stay "experimental" until ≥200 positive examples, then recall ≥0.5 at ≤1 false alarm per hour |
| 17 | **Posture and sit/stand, version 2.** A live skeleton model; a frame-level confusion matrix alongside event scores | Desk occupancy and ergonomics depend on it; rule-based sitting recall falls to 63% when desks hide legs | Technical evaluators, facilities (furniture) | Guarded per track; Low as aggregates | Sit-down/stand-up F1 from 0.447 to ≥0.60 on MEVA (±2 s); sitting recall ≥0.90 on a front/side office set |
| 18 | **Desk claiming detected from objects.** A desk claimed by a bag, laptop or coat but empty; items left behind; blocked exits. Builds on the COCO detector already used for phones, laptops, keyboards and monitors | VergeSense's differentiator; shows desk hoarding in hot-desk offices | Facilities, CFO | Low for objects; Guarded on assigned desks | Precision on "claimed but empty" desks ≥0.90 on a labelled desk set (proposed) |
| 19 | **De-duplication across cameras by floor geometry**, without appearance matching | Larger rooms need several cameras; double counts inflate peaks | Facilities, IT | Low; nothing about a person is kept | Double-count rate where views overlap <2% (proposed); combined time within tolerance ≥90% |
| 20 | **Better tracking, with published tracking scores.** Evaluate OC-SORT and BoT-SORT; appearance features kept for the session only | Every duration depends on keeping a person's identity; in one comparison BoT-SORT with appearance features added about 4 HOTA points over ByteTrack on MOT17 | Technical evaluators | Low if appearance features are never kept | IDF1 and ID switches per person-hour on a labelled office clip → IDF1 ≥0.75 (ByteTrack scores 0.73–0.77 on MOT17) |
| 21 | **SAML single sign-on (Okta, Entra ID) and unlimited viewers** | Basking includes SSO in every plan; Kisi supports SAML and SCIM ([Kisi](https://docs.kisi.io/references/plans_and_features/feature_matrix)) | IT | Low | SSO in every paid tier |
| 22 | **Evacuation headcount per zone.** An offline page with no login; flags when the camera count and the badge roster disagree | Badge roll calls miss tailgaters and visitors ([Verkada](https://www.verkada.com/updates/general-release-of-roll-call-reports/)); no product with camera-verified counts exists | Facilities, safety officer, CEO | Low (safety, aggregate); market as a supplement, never the official muster record | Fire-drill test → exact count in ≥95% of zones (proposed); drift per zone published |
| 23 | **Feeds to building management (heating and ventilation) and BI tools.** MQTT or BACnet gateway; an endpoint ready for Power BI | PNNL's 13–23% energy savings require counts to drive the HVAC | Facilities, sustainability, CFO | Low | Counts updated at least once a minute; claim "data that enables savings" until a metered case exists |
| 24 | **Search and a timeline over the event log.** Filters plus plain-language questions turned into filters; one timeline across cameras | Natural-language search became standard on camera platforms in 2025; Roomlog can offer it without video | Managers, IT, CEO demos | Low for questions about spaces; block per-track questions in occupancy-only mode | ≥90% of a fixed question set turned into the correct filter (proposed) |
| 25 | **Edge performance pack.** Exports to TensorRT, OpenVINO and Core ML; end-to-end fps per stream published on three named machines | The pipeline, not the model, limits speed; buyers need to know how big a box to buy | IT, integrators | Low | ≥10 fps per stream across ≥4 cameras on a Jetson Orin Nano-class box (proposed; NVIDIA's DeepStream reference runs 8–13 streams of 1080p at 30 fps there) |
| 26 | **Penetration test, SBOM and signed updates.** Each model release ships with its evaluation scores and can be rolled back | Security reviews ask for a penetration test and patching cadence before certificates | IT | Low | 0 open high or critical findings; every model release carries its score card |

### Later (9–24 months): enterprise, multi-site and the AI Act deadline

| # | Feature | Why it matters | Impresses | Legal status | Metric to publish → credible target |
|---|---|---|---|---|---|
| 27 | **Multi-site console.** Only aggregates leave each site; portfolio view, site comparison, benchmark lines from CBRE and JLL | Decisions across a portfolio carry the big savings; Basking's Pro tier compares sites | CFO, head of real estate, CEO with several offices | Low; EU data residency if hosted | ≥99.9% of hourly aggregates delivered; time to set up a new site reported |
| 28 | **SCIM user provisioning and roles per site** | Enterprise tiers expect it (Envoy puts SCIM in Enterprise) | IT | Low | User sync within 15 min (proposed) |
| 29 | **SOC 2 Type II and/or ISO 27001**, covering development, support and any hosted console | Expected of enterprise occupancy vendors (VergeSense, Butlr, Freespace, Basking) | IT, procurement | Makes enterprise sales possible | Certificate issued; scope stated publicly |
| 30 | **Named check-in without face recognition.** Badge events (Kisi, Verkada, Brivo), QR codes, Wi-Fi or calendar working location joined to door crossings; tailgating flagged as "two people, one badge"; time spent after badging in shown only as aggregates; HR system sync only after this exists | HR and return-to-office buyers want office days per person; a badge proves arrival, not staying ([The Register](https://www.theregister.com/2024/05/08/dell_return_office/)) | HR, CEO, security | Guarded: DPIA; works-council consent (Dutch law covers attendance systems); AI Act 4(b) if used to evaluate people; US notice laws; automated-decision rules if used in decisions | Badge-to-track match ≥95% for single-file entry; tailgating recall ≥0.8 at ≤1 false alarm per door per day (proposed) |
| 31 | **Visitor-system integration (Envoy, Sign In Solutions).** Door count against sign-ins; queue at reception | Flags unregistered entry without identifying anyone | Security, office manager | Low as aggregates | Precision of unregistered-entry alerts ≥0.8 (proposed) |
| 32 | **AI Act high-risk readiness for the activity module.** Risk management, technical documentation, logs, human oversight, accuracy by setting, instructions for use, quality-management system, conformity assessment, CE marking, EU database registration; a kit for customers covering their Art. 26 duties (inform workers' representatives, keep logs ≥6 months) | Per-person activity logs likely fall under Annex III 4(b) from 2 Dec 2027; releasing the code as open source does not exempt them | Enterprise legal teams in the EU, works councils | Required to sell the module in the EU | Conformity complete before 2 Dec 2027, or the module is not sold in the EU |
| 33 | **Forecasting and an assistant over aggregates.** Seats needed next quarter; "what if" sharing ratios; a Microsoft 365 Copilot connector | Where VergeSense and Basking are heading; needs enough data first | CFO, CEO | Low on aggregates | Forecast error for the weekly peak ≤10% (MAPE, proposed) |
| 34 | **Cleaning on demand.** Send room usage to the facilities-management or cleaning system (rooms that were used; toilets are never filmed) | Vendor cases claim cleaning cost cuts of 30–50% ([Density](https://density.io/resources/reducing-opex-with-density)) | Facilities | Low | Cleaning hours saved, from customer records |

### Never: features that cost more trust than they earn

| Feature | Why not |
|---|---|
| Emotion, engagement, stress, focus or attention scores | Banned in EU workplaces since 2 February 2025, with fines up to €35m or 7% of turnover; even the name "focus score" invites the reading ([FPF](https://fpf.org/blog/red-lines-under-eu-ai-act-unpacking-the-prohibition-of-emotion-recognition-in-the-workplace-and-education-institutions/)) |
| Per-person productivity scores or named activity timelines | Microsoft withdrew per-person Productivity Score after the backlash; H&M was fined €35.3m for profiles; AI Act high-risk with profiling; California's automated-decision rules from 2027; the stress gap measured by the APA |
| Face-recognition attendance as a default | Treated as de facto prohibited in Italy, €725k fingerprint fine in the Netherlands, ICO Serco notices in the UK, BIPA $1,000–5,000 per person in Illinois, and Texas and Colorado biometric laws. If ever built: a separate opt-in kiosk where the worker confirms their own identity, a badge alternative, templates kept on the device, and switched off in Illinois, Texas and Colorado unless consent is complete |
| Alerts about one person being idle, on the phone or away from the desk | The CNIL fined Amazon over idle-time indicators. The Conseil d'État later found the indicators proportionate but upheld the retention breach, so the legal line is contested; the backlash is not |
| Persistent profiles linking people across cameras by appearance | Creates per-person profiles that may become biometric identification; strengthens the AI Act's "monitoring behaviour" reading |
| Filming break rooms, toilets or lactation rooms | EDPB paras. 37–38, CNIL guidance, California AB 1331 |
| Age or gender estimation | No office use; sorting people by protected characteristics from biometric data is high-risk under AI Act Annex III 1(b) ([Annex III](https://artificialintelligenceact.eu/annex/3/)) |

## Conclusion

This research changes what Roomlog is. It began as an activity monitor that also counts people. The market, the law and the buyers all say it should be a space-utilisation product that also understands activity. The counting features are the ones with documented returns and the lowest legal burden, and they fall outside the AI Act's high-risk list. Delivering them on existing cameras without new hardware is a cost advantage no sensor vendor can copy. The activity signals become valuable only once they are reduced from facts about individuals to aggregate evidence for phone booths, focus rooms and furniture. That is the only form that will survive a works council, the 2 December 2027 high-risk deadline, and an employee reading the sign on the wall.

The second lesson is that honesty is a competitive feature, not a disclaimer. This market has almost no reviews, no independent audits, vendors who call their own counts estimates, and no published phone-detection metrics at all. A vendor that publishes precision per camera angle, false alarms per hour and confidence intervals, and hands buyers a kit to check the numbers in their own office, has an asset the established vendors lack. The flip side is that Roomlog's current numbers are not yet ones a buyer will recognise, and its licence position blocks any invoice. The next three months should fix those two problems before a single new detector is added.
