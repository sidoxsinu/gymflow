# 11 — References and research notes

The following are implementation references and evidence for hypotheses; no claim of market validation or real-world performance is made by this specification.

- Apple Continuity Camera setup and requirements: https://support.apple.com/en-in/102546 — same Apple Account, compatible devices, trust for USB; the phone is normally locked when used as a webcam. Test simultaneous cameras, do not assume support.
- MDN getUserMedia: https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia — camera access needs secure context; localhost is allowed. Member LAN HTTP page does not request camera.
- MDN secure contexts: https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts
- TensorFlow.js COCO-SSD: https://github.com/tensorflow/tfjs-models/tree/master/coco-ssd — pretrained detection; check package/model licenses and asset loading during implementation.
- go2rtc project: https://github.com/AlexxIT/go2rtc — candidate RTSP gateway; confirm actual stream/codec/security support before claiming integration.
- ONVIF profiles: https://www.onvif.org/profiles/ — consult device conformance and vendor docs.
- MDN Server-sent events: https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events — simple server-to-browser state propagation.
- Home-based physical activity strategies for healthy adults (scoping review): https://pmc.ncbi.nlm.nih.gov/articles/PMC12662578/ — identifies time, space, knowledge and other barriers; supports investigating context-aware home planning, not proof GymFlow works.
- Home-based exercise program intervention development: https://pmc.ncbi.nlm.nih.gov/articles/PMC11187404/ — participants identified time, space and equipment barriers; specific study population, do not generalize its findings as universal.
- WHO physical activity context: https://www.who.int/news/item/26-06-2024-nearly-1.8-billion-adults-at-risk-of-disease-from-not-doing-enough-physical-activity/ — broad public health context, not evidence that gym queues cause inactivity.

Gym overcrowding and equipment contention are working problem hypotheses from the discussion. Exact prevalence and product competitor differentiation must be independently verified before quoting statistics in the pitch. Do not invent interviews, quantified wait reductions or market-size estimates.

## Agent workflow sources (verified 10 Dec 2026)
- OpenAI Codex AGENTS.md: https://learn.chatgpt.com/docs/agent-configuration/agents-md
- OpenAI Codex review: https://developers.openai.com/blog/custom-code-review-rules-for-codex
- Antigravity browser: https://antigravity.google/docs/browser/
- Antigravity QA codelab: https://codelabs.developers.google.com/agentic-ui-automation-with-antigravity
- Manus credit model: https://manus.im/help/credits
These describe capabilities, not a guarantee of plan-specific access or comparative performance.

## Competitor context — verified 10 December 2026
These are vendor-described capabilities, not independently validated performance comparisons.

| Product | Relevant documented overlap | Implication for GymFlow |
|---|---|---|
| [OnSight](https://onsight-tech.com/) | Wall-mounted sensors, equipment usage analytics, heatmaps and maintenance insights | Equipment intelligence already exists. Do not describe OnSight as a camera product or claim novelty for occupancy analytics. |
| [EGYM Genius](https://knowledge.egym.com/en/genius/how-egym-genius-ai-works) and [Member App](https://knowledge.egym.com/en/member-app/workouts/training-plan) | Personalized plans, connected equipment, trainer/member-created workouts | Workout personalization is established. GymFlow's local camera-informed routing must be demonstrated, not assumed unique. |
| [Technogym App](https://www.technogym.com/en-US/support/post/what-is-technogym-app/) | Plans adapted to goals, equipment, location and available time | Equipment-aware planning is established; no first-to-market or superiority claim. |

GymFlow's demo focus is the specific end-to-end workflow: local camera evidence → canonical equipment state → uncertainty-aware member recommendations → explicit constrained rerouting, with measured owner analytics. These pages do not establish whether competitors do or do not support an identical real-time routing workflow. Do not infer feature absence or proven waiting-time reduction.
