# Bitracker --- UI Design Specification

**File:** `design.md`\
**Version:** 1.0\
**Status:** Approved design direction / implementation handoff\
**Product:** Bitracker (`com.ank09yadav.bitracker`)\
**Platform:** Android-first, iOS-ready; React Native + Expo Router

> This document is the source of truth for the UI redesign. Follow it
> before making visual or interaction decisions. Do not invent a new
> brand, remove existing functionality, or simplify away documented
> product behavior. If the existing code differs from this
> specification, inspect the implementation and preserve working
> business logic while applying the approved UI system.

------------------------------------------------------------------------

## 1. Product definition

Bitracker is a privacy-first, offline-first habit tracker and
digital-wellbeing companion. It helps people:

1.  Build and maintain positive routines.
2.  Protect attention from short-form video and impulsive scrolling.
3.  Work in intentional focus sessions.
4.  Reinforce consistency through personal, real-world rewards.
5.  Understand progress through meaningful, honest analytics.

**Brand promise:** Build consistency. Protect your focus.\
**Personality:** Calm Discipline, Warm Accountability.\
**Creative direction:** Premium Minimal + Balanced Personality + Retain
and refine the existing Bitracker identity.

The app should feel mature, reassuring, tactile, focused and human. It
must not feel like a generic dashboard template, a childish gamified
app, a spreadsheet, or a neon-heavy gaming product.

### Core design principles

-   **Calm by default, bold on action:** neutral surfaces dominate;
    semantic accents highlight important actions and states.
-   **Mindful friction, not punishment:** interventions are empathetic
    and supportive, never shaming.
-   **Tactile and offline-trusted:** progress, steppers and status
    changes feel clear and responsive.
-   **Progress over perfection:** skipped/frozen days and imperfect
    progress must be represented honestly.
-   **Clarity before decoration:** every visual element must communicate
    information or support an action.
-   **Feature parity:** existing capabilities and edge cases remain
    supported.
-   **Privacy is visible:** do not imply cloud sync, accounts, tracking
    or network-dependent features.

------------------------------------------------------------------------

## 2. Brand identity

-   Keep the **Bitracker** name and existing lightning-bolt identity.
-   Refine rather than replace the existing brand.
-   Use the lightning bolt as the app mark, avatar/compact brand symbol
    and restrained brand accent.
-   Do not place the lightning symbol decoratively on every screen.
-   Use the full wordmark where space permits; use the symbol in compact
    contexts.
-   Keep product UI icons functional and consistent. Do not replace
    navigation icons with emoji.
-   Emoji may be used selectively for user-defined habits, starter packs
    and personal rewards.

**Brand descriptors:** Minimal, trustworthy, focused, human, modern,
motivating.

**Suggested brand line:** "Build consistency. Protect your focus."

------------------------------------------------------------------------

## 3. Navigation and information architecture

### Approved primary navigation

Use a persistent **four-tab bottom navigation** in this order:

1.  **Today** --- daily execution and overview.
2.  **Habits** --- habit library, creation, packs and reward access.
3.  **Focus** --- focus sessions, No Shorts & Reels, Friction Guard and
    detox controls.
4.  **Stats** --- progress, trends and insights.

**Profile and Settings are opened from the avatar in the Today screen
header.** Do not add Profile as a fifth bottom tab unless a product
owner explicitly changes this decision.

### Navigation behavior

-   Today is the default landing screen.
-   Preserve sensible scroll positions when switching tabs.
-   Use native stack/push navigation for detail and settings sub-pages.
-   Use bottom sheets for contextual actions, pickers, inspectors and
    most forms.
-   Keep the bottom navigation visible on primary tab roots; hide it
    only when a focused full-screen experience requires it (for example,
    active Focus Mode).
-   The active tab must have a clear selected state that does not rely
    on color alone.
-   All controls must have accessible labels and touch targets.

### High-level screen map

``` text
App
├── Today
│   ├── Habit Detail
│   ├── New Habit
│   ├── Quick Actions Sheet
│   ├── Starter Pack Preview / Apply
│   ├── Reward Unlocked / Claim
│   └── Profile & Settings
├── Habits
│   ├── List View
│   ├── Heatmap Grid View (84 days)
│   ├── Search / Filters / Reorder
│   ├── New / Edit Habit
│   ├── Habit Detail
│   └── Reward Vault
├── Focus
│   ├── Focus Setup
│   ├── Active Focus Session
│   ├── Focus Completion
│   ├── No Shorts & Reels Controls
│   ├── Allowance Mode
│   ├── Friction Guard Rules
│   ├── Intervention Sheet
│   └── Permission Guidance
└── Stats
    ├── Week / Month / Year
    ├── KPI Summary
    ├── Goal Progress
    ├── Time-of-Day Insight
    ├── Focus / Detox Summary
    ├── 24-week Heatmap
    └── Per-habit Breakdown

Profile & Settings (avatar entry)
├── Identity & Salutation
├── Targets
├── Notifications & Reminders
├── Focus & Digital Detox
├── Experience & Privacy
└── Offline Data & Backups
```

------------------------------------------------------------------------

## 4. Design tokens

All screens must consume centralized semantic tokens. Avoid hard-coded
colors in screen components. The following values are the approved
baseline.

### 4.1 Color palette

  ------------------------------------------------------------------------
  Token              Light             Dark              Usage
  ------------------ ----------------- ----------------- -----------------
  `bg.canvas`        `#F7F8FA`         `#0B0D10`         App background

  `bg.surface`       `#FFFFFF`         `#15181E`         Cards, sheets,
                                                         dialogs

  `bg.subtle`        `#EEF1F5`         `#1E222A`         Recessed areas,
                                                         inputs, tracks

  `border.subtle`    `#E4E8EE`         `#262B35`         Hairlines,
                                                         dividers,
                                                         outlines

  `text.primary`     `#0F172A`         `#F8FAFC`         Main text and
                                                         headings

  `text.secondary`   `#64748B`         `#94A3B8`         Metadata and
                                                         helper text

  `accent.primary`   `#10B981`         `#34D399`         Completion,
                                                         progress, habit
                                                         strength

  `accent.focus`     `#6366F1`         `#818CF8`         Focus sessions,
                                                         timers, DND state

  `accent.detox`     `#F43F5E`         `#FB7185`         Digital shield,
                                                         quit habits,
                                                         interventions

  `accent.reward`    `#F59E0B`         `#FBBF24`         Rewards,
                                                         milestones and
                                                         unlocked treats

  `status.success`   Use accessible    Use accessible    Success
                     green             green             confirmation

  `status.warning`   Use accessible    Use accessible    Caution /
                     amber             amber             permission
                                                         attention

  `status.danger`    Use accessible    Use accessible    Destructive or
                     red               red               failed states
  ------------------------------------------------------------------------

Rules: - Semantic colors must remain consistent across all screens. - Do
not use accent colors as large decorative backgrounds by default. -
Ensure text contrast is accessible in both themes. - Never communicate
status through color alone; include text, iconography or shape. - Dark
mode uses dark neutral surfaces, not inverted light-mode cards. - Theme
options: Light, Dark and System.

### 4.2 Typography

Use the platform system sans family (Roboto on Android, SF Pro on iOS;
Inter only if already bundled and consistently used). Do not introduce
multiple unrelated font families.

  -------------------------------------------------------------------------
  Style                           Size               Weight Usage
  --------------- -------------------- -------------------- ---------------
  Hero metric /               28--48sp             700--800 Countdown, key
  timer                                                     progress metric

  Screen title                24--28sp             700--800 Today, Habits,
                                                            Focus, Stats

  Section title               18--20sp             650--700 Screen sections

  Card title                      16sp             600--700 Habit and card
                                                            headings

  Body                        14--16sp             400--500 Main
                                                            descriptions

  Metadata /                  12--13sp             500--600 Supporting
  chips                                                     information

  Micro label                     11sp                  600 Small labels
                                                            only
  -------------------------------------------------------------------------

-   Use tabular numerals for timers, counts, percentages, dates where
    alignment matters, and streak values
    (`fontVariant: ['tabular-nums']` where supported).
-   Avoid long all-caps labels.
-   Respect system font scaling. Do not clip enlarged text.

### 4.3 Spacing

Use a 4dp-based scale:

`4, 8, 12, 16, 20, 24, 32`

Recommended layout: - Screen horizontal inset: 20--24dp. - Card padding:
16--20dp. - Between related controls: 8--12dp. - Between cards:
12--16dp. - Between major sections: 24--32dp. - Standard input height:
52--56dp. - Standard button height: 48--52dp. - Minimum touch target:
44×44dp (prefer 48dp on Android).

### 4.4 Radius and elevation

  Token              Value Usage
  ---------------- ------- ----------------------------------
  `radius.sm`         10dp Small chips / compact controls
  `radius.md`         14dp Inputs and buttons
  `radius.lg`         20dp Cards and main surfaces
  `radius.sheet`      28dp Bottom sheet top corners
  `radius.pill`      999dp Pills and fully rounded controls

Use subtle ambient shadows in light mode. In dark mode, prefer tonal
separation and subtle borders rather than heavy shadows. Avoid stacked
shadows and excessive elevation.

### 4.5 Motion

Motion must communicate state, not decorate the interface.

  Interaction            Duration target
  -------------------- -----------------
  Micro feedback              120--180ms
  Button feedback             100--150ms
  Card transition             180--240ms
  Bottom sheet                250--350ms
  Reward celebration          500--800ms

-   Respect reduced-motion settings.
-   Preserve haptics preference and gate all haptics through the
    existing haptics utility.
-   Never delay a critical action for animation.
-   Use subtle completion feedback; avoid constant bouncing, pulsing or
    confetti.

------------------------------------------------------------------------

## 5. Global component standards

Build reusable components rather than duplicating screen-specific
versions.

### Required shared components

-   `AppHeader` --- title, date/context, avatar and screen actions.
-   `AppBottomSheet` --- common handle, title, close action, scroll area
    and safe-area footer.
-   `AppButton` --- primary, secondary, tertiary and destructive
    variants.
-   `AppCard` --- shared surface, border, radius and padding.
-   `AppInput` --- text, numeric, time and search inputs.
-   `HabitCard` --- supports all four habit types and reward states.
-   `ProgressRing` --- shared animated SVG ring.
-   `ProgressBar` --- linear goal progress.
-   `StatusPill` --- Focus, Shield, permission and habit states.
-   `HeatmapGrid` --- standardized cell sizing, labels and legend.
-   `RewardPill` / `RewardCard` --- locked, in-progress, ready and
    claimed states.
-   `InterventionSheet` --- personal message, alternatives and
    deliberate override.
-   `PermissionStatusBanner` --- permission state, explanation and setup
    action.
-   `ToastBanner` --- non-blocking success/error feedback, optional
    Undo.
-   `EmptyState` --- clear illustration/icon, short explanation and one
    primary CTA.
-   `SkeletonLoader` --- loading placeholders that match final layout.
-   `QuickActionSheet` --- habit actions replacing hidden native alert
    menus.

### Buttons

-   Primary: semantic accent fill, high-contrast label, clear
    pressed/disabled states.
-   Secondary: subtle surface or outlined treatment.
-   Tertiary: text/icon action, used sparingly.
-   Destructive: red semantic treatment and explicit confirmation for
    irreversible actions.
-   Do not use multiple equally prominent primary buttons in the same
    visual group.

### Bottom sheets and dialogs

-   Use one unified bottom-sheet pattern for forms, pickers, inspectors,
    interventions and contextual actions.
-   Sheets have a drag handle, clear title, close/dismiss affordance,
    scrollable content and safe-area-aware footer.
-   Centered dialogs are reserved for destructive confirmations or short
    critical decisions.
-   Backdrop dismissal must follow the risk of the action; do not
    silently discard unsaved data.
-   Replace routine `Alert.alert` feedback with app-native sheets or
    toasts.

### Feedback

-   Use toast/snackbar for non-blocking events: "Habit completed",
    "Backup exported", "Streak frozen for today".
-   Use confirmation sheets for meaningful or destructive decisions.
-   Include Undo when the operation can safely be reversed.
-   Error messages must explain what happened and the next useful
    action.

------------------------------------------------------------------------

## 6. Screen specifications

## 6.1 Today --- Daily command center

**Purpose:** Help the user understand the day at a glance and take the
next useful action quickly.

### Layout order

1.  **Header**
    -   Friendly time-aware greeting.
    -   Screen title / "Today".
    -   Current effective date.
    -   Compact live Detox status pill: Shield On, Allowance X/Y, or
        Shield Off.
    -   Avatar button opening Profile & Settings.
    -   Do not overcrowd the header with multiple unrelated icons.
2.  **Seven-day date strip**
    -   Seven compact day cells, including retroactive selectable dates.
    -   Clearly distinguish selected day, today and dates with
        completion activity.
    -   Show a subtle completion dot or state indicator under the date.
    -   Selected date must be visually obvious.
    -   Date strip must update when the effective day changes, including
        the configured night-owl cutoff.
    -   Future dates are not actionable.
3.  **Daily summary hero card**
    -   Completion ring with percentage.
    -   "X of Y completed" label.
    -   Show daily target progress when `dailyGoalTarget > 0`.
    -   Show ready-to-claim reward count when applicable.
    -   Zero-habit state must not show misleading 0% performance as if
        the user failed.
4.  **Quick-launch area**
    -   Prominent Start Focus action that opens Focus setup.
    -   Compact Detox status/action leading to Focus & Detox.
    -   Keep actions clear and avoid turning the section into a large
        promotional banner.
5.  **Habit filters**
    -   All, Remaining, Morning, Workday, Evening.
    -   Selected filter has strong contrast and a clear selected state.
    -   Horizontal scrolling is acceptable on narrow screens.
6.  **Routine-grouped habit list**
    -   Group by Morning, Workday, Evening and Anytime where relevant.
    -   Use the shared HabitCard component.
    -   Habit card tap opens Habit Detail.
    -   Quick action is type-aware:
        -   Check: complete / undo.
        -   Count: increment / decrement or open stepper.
        -   Timer: start timer / log time.
        -   Quit: log slip or show current limit/progress.
    -   Provide a visible `•••` action that opens QuickActionSheet. Do
        not rely on long-press alone.
    -   Long-press may remain as a secondary shortcut, never the only
        way to access actions.
7.  **Reward state**
    -   Show inline reward progress where a habit has a configured
        reward.
    -   Example in-progress: "🎁 Watch a movie · 6/8".
    -   When unlocked, replace progress with a clear "Claim reward"
        action.
    -   A claim must be explicit; unlocking is not the same as claiming.
8.  **Floating quick-add**
    -   A visible `+` FAB creates a habit from Today.
    -   Ensure it does not cover the last habit, bottom navigation or
        system gesture area.
    -   Provide an accessible label such as "Create habit".

### Today empty state

When the user has no habits: - Friendly zero-account / offline-first
message. - Explain that they can add a starter pack or create a custom
habit. - Show a compact 2×2 starter-pack preview where space permits. -
Primary CTA: "Create First Habit". - Secondary action: browse starter
packs. - Do not show empty analytics or fake progress. - The quick-add
affordance should remain available.

### Today quick action sheet

Include relevant actions based on habit type and state: - Mark complete
/ undo. - Add progress. - Start timer. - Skip today. - Freeze / preserve
streak (where supported). - Add or edit note. - View details. - Edit
habit. - View reward.

Do not show irrelevant actions. Use labels, not icon-only controls.

### Today edge cases

-   Selected date must refresh when effective date rolls over.
-   Historical dates remain inspectable and editable only where the
    product allows.
-   Future dates are read-only.
-   Unscheduled days must not show misleading completion controls.
-   Daily target should be visible only when configured.
-   Completion ring denominator must reflect habits scheduled for the
    selected effective date.
-   Empty and partially configured states must remain useful.

------------------------------------------------------------------------

## 6.2 Habits --- Library and management

**Purpose:** Manage the complete habit collection without clutter.

### Header and controls

-   Screen title "Habits".
-   Active and archived counts.
-   Visible "New" action.
-   Packs shortcut.
-   List / Grid toggle.
-   Search field.
-   Filter chips for All, Daily, Weekdays, Flexible and Archived.
-   Reorder Mode toggle. Do not permanently show up/down arrows on every
    card.

### List mode

-   Shared HabitCard visual language.
-   Show name, icon/color, frequency and useful progress metadata.
-   Keep the primary action type-aware.
-   Provide accessible edit and archive actions.
-   Preserve custom priority ordering.

### Grid mode

-   Display the existing 84-day habit heatmap.
-   Keep cells compact but tappable.
-   Provide weekday/month context and a clear legend.
-   Do not sacrifice readability to fit too many cells.

### Starter packs

Preserve the existing packs: - Student Focus. - Office Desk. - Gen Z
Reset. - Everyday Wellness.

Each pack preview should show: - Pack name and intended audience. -
Habit count. - Short description. - Preview action. - Add Pack action.

Applying a pack must not silently duplicate existing habits. Explain
what will be added and provide a clear confirmation.

### Empty state

Explain that no habits exist yet, with "Create First Habit" and "Browse
Starter Packs" actions.

------------------------------------------------------------------------

## 6.3 New / Edit Habit flow

**Purpose:** Make habit creation understandable without presenting every
advanced option at once.

Use a scrollable bottom sheet or dedicated form screen with progressive
sections. Keep the form accessible with the keyboard visible.

### Form sections

1.  **Habit identity**
    -   Name.
    -   Optional description.
    -   Icon/emoji.
    -   User-selectable habit color from the approved accessible
        palette.
2.  **Habit type**
    -   Check / Yes-No (`boolean`).
    -   Count / Quantity (`quantity`).
    -   Timer / Focus minutes (`timer`).
    -   Quit / At-most limit (`quit`).
3.  **Type-specific target**
    -   Check: yes/no completion.
    -   Count: target quantity and unit.
    -   Timer: target minutes.
    -   Quit: allowed maximum/limit; explain how slips affect success.
4.  **Routine block**
    -   Morning.
    -   Workday.
    -   Evening.
    -   Anytime.
5.  **Frequency**
    -   Daily.
    -   Weekdays.
    -   Custom weekdays.
    -   X times per week.
    -   Every N days / interval.
    -   Clearly summarize the chosen schedule.
6.  **Reminder**
    -   On/off.
    -   Time.
    -   Relevant scheduling options.
    -   Explain notification permission if needed.
7.  **Optional reward**
    -   Collapsible section "Add a reward".
    -   Reward icon/emoji and title.
    -   Trigger: daily target reached or streak milestone.
    -   Streak milestone value when selected.
    -   Clearly label this as a real-life self-reward, not an in-app
        currency.
8.  **Save**
    -   Clear primary Create Habit / Save Changes button.
    -   Disabled state until required fields are valid.
    -   Inline validation and helpful errors.

Do not put every advanced setting on the first visible viewport. Use
progressive disclosure, but never hide essential settings behind unclear
gestures.

------------------------------------------------------------------------

## 6.4 Habit Detail

**Purpose:** Give one habit a complete, understandable history and daily
action space.

### Layout

-   Header with back, edit and delete/archive actions.
-   Habit icon and restrained color wash.
-   Habit title, frequency and routine block.
-   Current streak, longest streak and Habit Strength pills.
-   Linked reward card and unlock progress when configured.
-   Today's progress card:
    -   Progress value and target.
    -   Type-specific stepper/action.
    -   Skip Today / Freeze where supported.
    -   Log Slip for Quit habits.
    -   Add Note.
-   112-day heatmap.
-   Monthly calendar with previous/next month navigation.
-   Day Inspector bottom sheet for historical date details, status and
    note.

### Calendar legend

Clearly distinguish: - Completed. - Partial. - Skipped / Frozen. -
Missed / failed where applicable. - Note attached.

Future dates are non-actionable. Unscheduled days must not display
misleading quick controls.

------------------------------------------------------------------------

## 6.5 Focus --- Focus and Digital Detox hub

**Purpose:** Give deep work and attention protection first-class
visibility.

The Focus tab is the dedicated home for: - Focus Mode. - No Shorts &
Reels. - Allowance Mode. - Friction Guard / Intervention Rules. -
Permission status and setup.

### Focus hub layout

1.  Header: "Focus" / "Focus & Detox".
2.  Focus session hero:
    -   Start Focus button.
    -   Default duration or last-used duration.
    -   Optional current session status.
3.  Shield card:
    -   Shield On / Off / Allowance state.
    -   Allowance counter X/Y where applicable.
    -   Clear action to manage protection.
4.  Friction Guard card:
    -   Guard enabled/disabled state.
    -   Number of active triggers or scheduled reminders.
    -   Manage rules action.
5.  Permission status:
    -   Accessibility service status.
    -   DND policy access status.
    -   Explain why each permission is needed.
6.  Recent focus summary, where data exists.

### Focus setup

-   Presets: 15m, 25m, 45m, 60m.
-   Custom duration control.
-   Optional habit link (timer or another compatible habit).
-   Toggle: Enable Do Not Disturb.
-   Toggle: Lock No Shorts & Reels during session.
-   Show permission status beside each platform capability.
-   Missing DND permission must not block the timer.
-   Explain the effect before opening Android settings.

### Active focus session

-   Dedicated, distraction-free full-screen canvas.
-   Calm dark-tinted visual treatment using Focus Indigo.
-   Large circular countdown with tabular numerals.
-   Remaining time and linked habit (if any).
-   Status badges: DND Active / DND unavailable / Shorts Blocked /
    Shield unavailable.
-   Pause and Resume.
-   End Early.
-   Avoid unrelated navigation or distracting metrics.

### End-early flow

-   Show a short supportive intervention: "You have 12 minutes left.
    Would you like to stay focused?"
-   Offer "Keep focusing" as the safe primary action.
-   Offer a deliberate "End session" action.
-   Do not shame the user or make exiting impossible.
-   If Friction Guard is configured, use the saved personalized copy and
    alternatives.

### Completion flow

-   Restore the previous DND / interruption state.
-   Log elapsed focus minutes to the linked habit where applicable.
-   Evaluate reward unlocks.
-   Show session duration and concise completion feedback.
-   Provide "Done" and an optional next action.

### DND requirements

-   Explain that Android DND behavior follows the user's system policy.
-   Request `ACCESS_NOTIFICATION_POLICY` access only when the user
    enables DND.
-   If access is missing, offer a one-tap route to system settings.
-   Timer must remain usable without DND permission.
-   Save the previous interruption filter and restore it when the
    session ends or is cancelled.
-   Never blindly force DND off if it was already active before the
    session.
-   Show a truthful state if the native module is unavailable.

------------------------------------------------------------------------

## 6.6 No Shorts & Reels / Detox controls

### Shield states

Represent these states distinctly: - **Strict protection ON:**
short-form feeds are blocked. - **Allowance mode:** limited viewing is
allowed; show X/Y. - **Protection OFF:** service is not actively
blocking.

Never imply that protection is active if Accessibility permission is
missing or the native service is unavailable.

### Permission onboarding

-   Explain what the Accessibility Service does and why Bitracker needs
    it.
-   Clearly state that detection/blocking is performed on-device.
-   Provide guided Android settings steps.
-   Handle Android Restricted Settings for sideloaded apps with clear
    instructions where relevant.
-   Provide a status check and retry action.
-   Explain that this capability is Android-specific and unavailable on
    iOS, Web and Expo Go where applicable.

### Allowance mode

-   Explain the selected allowance.
-   Show remaining count X/Y.
-   Make the automatic re-arm behavior clear.
-   Do not hide the strict mode option.
-   Before switching from strict mode, trigger Friction Guard if
    enabled.

------------------------------------------------------------------------

## 6.7 Friction Guard / Mindful Intervention

**Purpose:** Introduce a supportive pause at moments when the user is
about to override a commitment.

### Trigger events

-   User tries to turn off No Shorts & Reels.
-   User requests Allowance Mode.
-   User logs a slip on a Quit habit.
-   User ends Focus Mode early.
-   Scheduled temptation-window check-in.

### Intervention sheet layout

1.  Personal greeting using optional salutation and display name.
2.  User's saved reminder message.
3.  One to three positive alternative actions.
4.  Short pause / countdown or hold-to-proceed interaction.
5.  Primary safe action: "Keep Shield On" / "Continue Focus".
6.  Secondary deliberate override: "Turn Off Anyway" or "Allow X
    Shorts".

### Tone and behavior

-   Empathetic, direct and non-judgmental.
-   Never use guilt, insults, shame or fear-based copy.
-   The user remains in control.
-   A hold or short countdown adds intentional friction; it must not
    become an inaccessible trap.
-   Provide haptic feedback only when enabled.
-   Respect cooldown settings and avoid repeated notifications that
    become spam.

### Guardrail rule builder

Allow users to configure: - Action-trigger toggles. - Custom reminder
title/message. - One to three alternatives. - Cooldown duration. -
Scheduled temptation-window reminders (time, days and message). -
Optional follow-up notification after an override.

------------------------------------------------------------------------

## 6.8 Self-Rewards / Treat Vault

**Purpose:** Encourage real-world rewards chosen by the user. Do not
introduce points, coins or artificial currency.

### Reward states

-   Not configured.
-   In progress.
-   Unlocked / ready to claim.
-   Claimed.
-   Historical record.

### Unlock types

-   Daily habit reward when its daily target reaches 100%.
-   Streak milestone reward (for example, 7-day or 30-day streak).
-   Daily Sweep reward when all habits scheduled for the day reach 100%.

### Unlock feedback

-   Show the specific habit/goal that unlocked the reward.
-   Show the reward title and icon.
-   Offer "Claim Now" and "Save for Later".
-   Use a short, restrained celebration and optional haptic.
-   Do not automatically mark a reward claimed.

### Reward Vault

Two sections or tabs: - Ready to Claim. - Claimed History.

Claimed history should include reward name, associated habit/goal and
claim date/time. Make empty states clear.

------------------------------------------------------------------------

## 6.9 Stats & Insights

**Purpose:** Make progress understandable, honest and actionable.

### Layout

1.  Screen title "Stats & Insights".
2.  Week / Month / Year segmented control.
3.  Hero insight / summary.
4.  2×2 KPI cards:
    -   Completion Rate and prior-period delta.
    -   Top Streak.
    -   Completed count.
    -   Average Habit Strength and best day.
5.  Goal Progress card:
    -   Daily target.
    -   Weekly objective.
6.  Time-of-Day insight.
7.  Completion bar chart.
8.  Focus minutes and Shorts blocked summary.
9.  24-week overall contribution heatmap.
10. Per-habit consistency breakdown.

### Analytics rules

-   Use actual on-device data only.
-   Clearly label the selected reporting period.
-   Empty data should say that tracking has not started; do not invent
    insights.
-   Distinguish zero from unavailable/not enough data.
-   Show chart labels and accessible summaries.
-   Keep heatmap legends consistent across the app.
-   Preserve existing scoring semantics and streak units.

------------------------------------------------------------------------

## 6.10 Profile & Settings

**Purpose:** Make settings scannable and grouped, not one long
unstructured list.

Open from the Today header avatar.

### Sections

**Identity & Salutation** - Display name. - Preferred salutation: Mr.,
Ms. or None (optional and user-controlled). - Avatar selection: gallery
and offline presets.

**Targets** - Daily goal target. - Weekly objective. - Show how
configured targets are used in Today and Stats.

**Notifications & Reminders** - Per-habit reminders. - Editable Morning
Briefing time. - Editable Streak Saver time. - Actionable notification
preview. - Permission state and test/retry affordance where appropriate.

**Focus & Digital Detox** - No Shorts & Reels state. - Accessibility
permission status and guided setup. - DND policy permission status. -
Friction Guard rules and scheduled check-ins.

**Experience & Privacy** - Theme: Light / Dark / System. - Night-Owl Day
Cutoff (12 AM--4 AM). - Haptics toggle. - Biometric / device lock. -
Explain local/offline privacy behavior.

**Offline Data & Backups** - Export Full Backup (JSON). - Export
Spreadsheet (CSV). - Automatic 7-day snapshots. - Restore from backup. -
Reset All Local Data in a clearly separated danger zone.

### Settings design rules

-   Use grouped cards and sub-pages/sheets.
-   Each row has a concise title, supporting description and clear
    current value/state.
-   Keep dangerous actions visually separated.
-   Reset requires explicit confirmation.
-   Never imply that data is synced to a cloud account.

------------------------------------------------------------------------

## 7. Global states and interaction behavior

Every screen must be designed and implemented for relevant states:

-   Initial / first-use.
-   Populated.
-   Empty.
-   Loading.
-   Success.
-   Error.
-   Disabled.
-   Permission missing.
-   Permission denied.
-   Offline (the normal product state).
-   Partial data / not enough history.
-   Keyboard visible.
-   Large text / accessibility settings.
-   Dark theme.
-   Historical date selected.
-   Destructive confirmation.

### Interaction rules

-   Every visible button must perform the action its label advertises.
-   Every icon-only button must have an accessibility label and adequate
    touch target.
-   Do not rely on long-press or swipe as the only way to discover an
    important action.
-   Provide pressed, disabled, selected and loading states.
-   Confirm destructive actions.
-   Use optimistic updates only when rollback/error handling is defined.
-   Do not silently discard unsaved form data.
-   Keep Android back behavior predictable.
-   Use safe-area insets for status/navigation bars and bottom sheets.

------------------------------------------------------------------------

## 8. Accessibility and responsive behavior

-   Target WCAG AA contrast for text and important controls.
-   Minimum 44×44dp touch targets; prefer 48dp for primary Android
    controls.
-   Support system font scaling and avoid clipped content.
-   Use screen-reader labels and meaningful reading order.
-   Do not communicate state using color alone.
-   Provide visible focus/pressed states where relevant.
-   Respect reduced-motion preferences.
-   Respect device safe areas and system bars.
-   Test on compact and large Android screens.
-   Use flexible widths and scrollable content instead of fixed-height
    layouts.
-   Ensure bottom actions remain reachable when the keyboard is open.

------------------------------------------------------------------------

## 9. Existing product logic that UI must preserve

The redesign is not permission to change domain logic.

### Habit types

-   `boolean` --- Check / Yes-No.
-   `quantity` --- Count / target amount.
-   `timer` --- Focus minutes.
-   `quit` --- At-most limit.

For Quit habits, progress at or below the configured limit is
successful; exceeding it is a failed state according to existing product
logic. The UI must explain this clearly.

### Frequency types

-   Daily.
-   Weekdays.
-   Custom weekday array `[0..6]`.
-   `times_per_week`.
-   Interval / every N days.

For `times_per_week`, streaks are measured in weeks, not days. The UI
must label the unit correctly.

### Scoring

-   Preserve current streak and longest streak.
-   Preserve Habit Strength (0--100%) and the existing
    frequency-normalized EMA scoring engine.
-   Skipped/frozen days preserve streak and strength without
    incrementing or penalizing.
-   Do not visually imply that a skipped/frozen day is a failure.

### Historical tracking

-   Preserve retroactive date selection and inspection.
-   Future dates are not actionable.
-   Unscheduled days must not expose misleading quick controls.
-   Respect effective-day cutoff and refresh the Today date strip when
    the effective date rolls over.

### Existing visual/data periods

-   Habits grid: 84 days.
-   Habit Detail heatmap: 112 days.
-   Stats overall heatmap: 168 days / 24 weeks.

Do not accidentally make these periods identical during refactoring.

------------------------------------------------------------------------

## 10. Platform, privacy and engineering constraints

-   Product is offline-first and zero-account.
-   Primary persistence is local SQLite (`bitracker.db` via
    `expo-sqlite`).
-   AsyncStorage fallback exists for web.
-   Automatic rolling 7-day JSON snapshots exist.
-   No cloud dependency or external network call should be introduced
    for core functionality.
-   Preserve existing backup compatibility and schema migration
    requirements.
-   Existing Android No Shorts functionality uses a custom Accessibility
    Service and native module.
-   No Shorts blocking is Android-specific; do not imply parity on
    iOS/Web/Expo Go.
-   DND control is Android-specific and depends on notification policy
    access.
-   Permission UI must be honest about unavailable capabilities.
-   Keep business logic, scoring, storage and native service code
    separate from visual components.
-   Do not rewrite native modules or storage architecture merely to
    implement a visual change.

### Backup and migration

The product brief specifies schema version 3 migration while preserving
version 2 backups. Any implementation touching data structures must
inspect the current code and implement safe migration/restore behavior.
Do not assume a schema change is UI-only.

### New data concepts to account for

Habit reward (optional):

``` ts
type HabitReward = {
  title: string;
  icon: string;
  trigger: 'daily' | 'streak';
  streakMilestone?: number;
};
```

User settings concepts:

``` ts
type FocusDefaults = {
  durationMinutes: number;
  enableDnd: boolean;
  enableNoShorts: boolean;
};
```

Intervention rules should represent: - Trigger type. - Custom message. -
One to three alternatives. - Cooldown. - Optional scheduled reminder
configuration.

These are conceptual handoff shapes. Inspect existing types and database
conventions before implementation; do not duplicate or break existing
schemas.

### DND native behavior

The Android implementation must: - Check whether notification policy
access is granted. - Open
`Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS` when the user
requests setup. - Save the previous interruption filter before changing
it. - Restore the previous filter after session
completion/cancellation. - Handle unavailable permission/module states
gracefully. - Never blindly set DND to OFF if it was active before the
session.

------------------------------------------------------------------------

## 11. Implementation guidance for the design agent

Before coding:

1.  Inspect the repository structure and existing screens.
2.  Read current theme tokens, navigation, types, database schema,
    scoring utilities, notification service and native Android modules.
3.  Identify which components already exist and extend them where
    possible.
4.  Map each screen requirement to the existing route and component.
5.  Do not change data logic just to make a visual component easier.
6.  Confirm platform capability before showing a control as available.

During implementation:

-   Use semantic tokens from centralized theme files.
-   Prefer reusable, typed components.
-   Keep screen components focused on layout and orchestration.
-   Keep business rules in existing domain/service layers.
-   Preserve current persistence and backup behavior.
-   Use existing project dependencies unless a new dependency is
    justified.
-   Avoid external images/assets for core UI; prefer local/vector assets
    and native icons.
-   Implement loading, empty, error, disabled and permission states.
-   Test both light and dark themes.
-   Test keyboard, safe areas and small screens.
-   Do not use placeholder controls that look functional but do nothing.

After implementation:

-   Run the project's existing lint, type-check and test commands.
-   Verify all primary navigation routes.
-   Verify all four habit types.
-   Verify all frequency modes and streak semantics.
-   Verify date rollover and historical-date behavior.
-   Verify Focus session pause/resume/end/completion.
-   Verify DND restoration behavior on supported Android devices.
-   Verify Accessibility permission and Shield status messaging.
-   Verify reward unlock, save-for-later, claim and history.
-   Verify JSON/CSV export and restore compatibility.
-   Report platform-specific limitations honestly.

------------------------------------------------------------------------

## 12. Screen acceptance checklist

A screen is not complete just because the static layout looks correct.

### Visual

-   [ ] Uses approved semantic color tokens.
-   [ ] Uses approved typography hierarchy.
-   [ ] Uses spacing and radii consistently.
-   [ ] Looks correct in light and dark themes.
-   [ ] Has no clipped text or overlapping controls.
-   [ ] Uses consistent iconography and card styles.

### UX

-   [ ] Primary action is immediately discoverable.
-   [ ] All visible controls have a defined behavior.
-   [ ] Empty, loading, error and disabled states are covered.
-   [ ] Confirmation and feedback patterns are consistent.
-   [ ] Touch targets and accessibility labels are present.
-   [ ] Back and dismissal behavior is predictable.

### Product integrity

-   [ ] Existing functionality is preserved.
-   [ ] Habit and scoring semantics are unchanged.
-   [ ] Offline behavior is preserved.
-   [ ] Permissions are explained honestly.
-   [ ] No false cloud/sync claims.
-   [ ] No fake analytics or reward states.

### Engineering

-   [ ] Uses reusable components and semantic tokens.
-   [ ] Does not duplicate domain logic.
-   [ ] Handles safe areas and keyboard.
-   [ ] Passes type-check/lint/tests where configured.
-   [ ] Works on supported Android devices and degrades honestly
    elsewhere.

------------------------------------------------------------------------

## 13. Priority order for redesign

Implement and review in this order:

1.  **Today Dashboard** --- establishes the main design language and
    daily execution experience.
2.  **Focus Hub and Active Focus** --- flagship focus and digital-detox
    experience.
3.  **Habits Library and Habit Creation** --- core habit management.
4.  **Habit Detail and historical inspector** --- tracking depth and
    calendar.
5.  **Friction Guard** --- intervention and rule builder.
6.  **Rewards and Treat Vault** --- unlock, claim and history.
7.  **Stats & Insights** --- analytics and goal progress.
8.  **Profile & Settings** --- grouped preferences, permissions and
    backup.
9.  **System states and accessibility polish** --- full cross-screen
    consistency.

For each screen, produce a complete implementation, not only a mockup:
layout, components, interaction behavior, state coverage and responsive
behavior.

------------------------------------------------------------------------

## 14. Non-negotiable design decisions

-   Retain the Bitracker brand and lightning-bolt identity.
-   Premium Minimal visual style.
-   Balanced, warm and motivating personality.
-   Light, Dark and System themes.
-   Four primary tabs: **Today · Habits · Focus · Stats**.
-   Profile/Settings via the Today header avatar.
-   Semantic accent mapping: Green = completion, Indigo = focus, Rose =
    detox, Amber = rewards.
-   Bottom sheets are the standard for forms, inspectors and contextual
    actions.
-   Centered dialogs are reserved for destructive confirmations.
-   Today includes date strip, daily summary, Focus/Detox entry points,
    habit filters, habit cards, reward states and quick-add.
-   No Shorts, Focus and Friction Guard must be discoverable first-class
    experiences.
-   No account, no cloud dependency and no external network dependency
    for core app use.
-   Preserve all existing domain logic and platform constraints.

**Final instruction to the agent:** Design for a real person using
Bitracker every day. Make the next action obvious, the progress honest,
the interface calm and the underlying behavior reliable. When in doubt,
prefer clarity, accessibility, consistency and preservation of existing
functionality over visual novelty.
