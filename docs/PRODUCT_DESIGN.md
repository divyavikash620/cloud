# Product experience

## Screen responsibilities

Home introduces Cloud Fundamentals and Infrastructure Reliability. The illustration is conceptual. Explore failure scenarios opens a native preview without writing history. Academy separates the two chapter counts and shows prerequisites before an attempt. Checkpoint Alpha opens both Into Reality and Chapter II.

Learn, Predict, Experiment, Challenge and Debrief form one attempt. Predictions stay private. The experiment and challenge use the same field permissions. Only the API awards progress. A capstone debrief requires both the saved simulation and ordered CloudLab recovery evidence.

## Interaction decisions

| Location | State and responsibility |
| --- | --- |
| `#/home` | Static illustration, next unlocked lesson, links to real workspaces and unsaved preview |
| `#/academy` | API-defined prerequisites, inspectable locked levels and replayable completions |
| `#/mission/<id>` | One in-memory attempt. Prediction is required for practice. Debrief requires a successful server verdict for the attempt. |
| `#/playground` | Independent editable draft and selected recording. The inspector reads recorded IDs. Draft controls are separate. |
| `#/cloudlab` | Two allowlisted templates. The recovery exercise uses the load-balancing project. |
| `#/experiments` | Up to 20 managed local runs. Compare two saved runs or reopen one in Playground. |
| `#/settings` | Local appearance, motion, speed and desktop sidebar, build revision, runtime diagnostics and confirmed progress reset |

The compact rail becomes a modal drawer on phones. Smaller windows stack configuration and analysis below the network. Browser history navigates screens. Returning to a screen restores in-memory work and pauses playback. Reloading the application loses unsaved drafts. The last completed challenge persists independently of the browser.

## Visual system

The reference informed the two-column welcome composition, connected learning path, warm accents, persistent rail, compact simulation controls and paired comparison panels. The header uses breadcrumbs and real appearance controls. No account, notification or search service is implied.

- `style.css` defines the warm ivory and charcoal palettes. Canvas, surface, soft fill, border, text, muted, selected, accent and semantic traffic variables are shared. Amber indicates routing or waiting, blue marks active traffic, green indicates completion and red identifies rejection. Labels and icons accompany colors.
- Inter Variable carries interface and lesson text. JetBrains Mono marks event times, counts and identifiers. Both ship locally. Shared components use keyboard navigation, focus rings and native dialog behavior.
- `public/appearance.js` runs before the application stylesheet without inline script permissions. Explicit light and dark preferences override the device. System follows changes. Storage failure falls back to in-memory preferences. The OS reduced-motion setting takes precedence over motion effects.

## What the graphics mean

The welcome scene and lesson diagrams explain concepts. The simulated topology replays discrete transitions. Token movement illustrates an already recorded event. Its duration has no connection to packet travel or simulated service time. Waiting slots belong to a worker and exclude its active request. The bottom dock labels full-run results separately from the current trace prefix.

CloudLab distinguishes a planned diagram from the latest verified observation. A TCP check cannot guarantee HTTP success. Only the measured console shows actual response bodies and elapsed time. Differences between runs with different arrival schedules or server parameters cannot be attributed solely to a routing algorithm.


## Incident inspection

- The configuration panel holds the editable schedule and probe settings. Disabled probes retain their values. Removing a worker named in the schedule surfaces an error. Recording labels, queue contents and metrics continue to describe the saved inputs until a new execution succeeds.
- Each worker shows both physical condition and routing eligibility. The incident strip offers change buttons and a jump list including probes. Select a marker to apply the prefix ending at that event. Step backward to inspect the preceding state, even within a crash group. The trace can filter probes separately.
- The Incidents tab distinguishes detection delay from recovery recognition delay. Short flaps can escape detection. Follow a failed request to its cause. Unassigned failures have no worker. Capacity rejection has its own total.
- Comparisons identify changes to policy, probes, timing, workload, schedule and worker configuration. Missing measures use a dash. Both recordings can reopen independently. Measured HTTP samples stay in CloudLab.
- The lab checklist retains expandable baseline, degraded and recovery evidence. A new inspection can invalidate earlier phase evidence. Recheck an interrupted project before taking action. Validate before removing a project.
- Use Tab and Shift+Tab to move between controls, arrows in tab lists and on the event slider, Enter or Space on buttons, and Escape to dismiss dialogs. Read the selected event at rest. The playback clock does not announce every step through a live region.
