# Product experience

## Plan and screen responsibilities

1. Preserve the v0.2 engine, API, file store, CSRF protection and Compose runner. Check the baseline on disposable data. Build one responsive shell with hash navigation, persistent appearance and separate environment observations.
2. Make Home a choice between guided learning, the sandbox and real operations. Use original, conceptual infrastructure illustrations. Academy shows one connected chapter, prerequisites, progress and the selected mission.
3. Teach each mission through Learn, Predict, Experiment, Challenge and Debrief. Predictions are private practice. Only the existing validation endpoint can award progress.
4. Give Playground a bounded desktop workspace. Show the current event and individual server queues above the timeline. Keep final metrics, individual requests and trace inspection in the analysis dock.
5. In CloudLab, distinguish planned topology, observed container state and measured HTTP samples. Keep an interrupted project accessible across navigation.
6. Give Experiments a saved-run browser, input details and comparisons. Use Settings for local preferences, diagnostic refresh and progress recovery.
7. Exercise the complete application through Spring Boot, review screenshots in both themes at realistic widths and document limits.

## Interaction decisions

| Location | State and responsibility |
| --- | --- |
| `#/home` | Static illustration, next unlocked lesson, links to real workspaces and unsaved preview |
| `#/academy` | API-defined prerequisites, inspectable locked levels and replayable completions |
| `#/mission/<id>` | One in-memory attempt. Prediction is required for practice. Debrief requires a successful server verdict for the attempt. |
| `#/playground` | Independent editable draft and selected recording. The inspector reads recorded IDs. Draft controls are separate. |
| `#/cloudlab` | Two allowlisted templates. The recovery exercise uses the load-balancing project. |
| `#/experiments` | Up to 20 managed local runs. Compare two saved runs or reopen one in Playground. |
| `#/settings` | Local appearance, motion, speed and desktop sidebar, diagnostics and confirmed progress reset |

The compact rail becomes a modal drawer on phones. Smaller windows stack configuration and analysis below the network. Browser history navigates screens. Returning to a screen restores in-memory work and pauses playback. Reloading the application loses unsaved drafts. The last completed challenge persists independently of the browser.

## Visual system

The reference informed the two-column welcome composition, connected learning path, warm accents, persistent rail, compact simulation controls and paired comparison panels. The header uses breadcrumbs and real appearance controls. No account, notification or search service is implied.

- `style.css` defines the warm ivory and charcoal palettes. Canvas, surface, soft fill, border, text, muted, selected, accent and semantic traffic variables are shared. Amber indicates routing or waiting, blue marks active traffic, green indicates completion and red identifies rejection. Labels and icons accompany colors.
- Inter Variable carries interface and lesson text. JetBrains Mono marks event times, counts and identifiers. Both ship locally. Shared components use keyboard navigation, focus rings and native dialog behavior.
- `public/appearance.js` runs before the application stylesheet without inline script permissions. Explicit light and dark preferences override the device. System follows changes. Storage failure falls back to in-memory preferences. The OS reduced-motion setting takes precedence over motion effects.

## What the graphics mean

The welcome scene and lesson diagrams explain concepts. The simulated topology replays discrete transitions. Token movement illustrates an already recorded event. Its duration has no connection to packet travel or simulated service time. Waiting slots belong to a worker and exclude its active request. The bottom dock labels full-run results separately from the current trace prefix.

CloudLab distinguishes a planned diagram from the latest verified observation. A TCP check cannot guarantee HTTP success. Only the measured console shows actual response bodies and elapsed time. Differences between runs with different arrival schedules or server parameters cannot be attributed solely to a routing algorithm.
