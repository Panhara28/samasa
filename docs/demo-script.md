# Customer demo script: Atlas CMDB

A 20-minute walk-through of the simulation. Every step uses the demo data, so nothing here reaches a real system.

## Before the demo

1. Start the app: `npm run dev`, then open http://localhost:3000. For a hosted demo, use the build your team deployed.
2. Open **Settings** and choose **Reset demo data**, so everyone starts from the same data.
3. Sign in as **Sokha Chan (Admin)** using the role switcher in the user menu (top right). Set the header's tenant to **All tenants**.
4. Use a wide window (1440 px or more) and the light theme for a projector.
5. Keep this script open on a second screen.

Checked on 2026-12-29: every page opens without errors for the admin, CMDB manager, CI owner, auditor and read-only roles, and for the helpdesk users of both tenants. Run through in Chrome on 2027-01-01; the search fix it found is in #48, the date fix in this PR.

## The story

Atlas is the single source of truth for everything IT runs, who owns it, and what depends on what. It keeps that truth safe with roles, tenants and a full audit trail.

## 1. Dashboard (2 min)

- Open **Dashboard**. Point at open incidents, pending changes, expiring licenses and **Recent activity**.
- Select an activity row: it opens the item it's about, such as a CI's history or a workflow.

## 2. Find and understand a CI (4 min)

- Open **CI Explorer**. Search for `pnh-srv`, filter by type or status, and save the view. The save dialog says who will see it: with **All tenants** picked, the admin's view is shared with every tenant.
- Open a CI. Walk through its tabs: details, **relationships**, tickets, licenses, weaknesses and **history**.
- Open **Relationship Map** to show what depends on it, from business service down to network. **Service Map** draws a whole service at once (70+ boxes for Business Registration Portal): zoom in before talking about it.

## 3. Change safely (4 min)

- Open **Changes** and create a change on **portal-web**. Show the impact analysis: Business Registration Portal is at risk, with the CIs it touches. (A server with no business service on top shows "Business services at risk 0".)
- Still as the admin, open the change: there is no Approve button, only a note that someone else has to decide. Nobody approves their own change.
- Switch to **Dara Kim (CMDB Manager)** with the role switcher and approve it. A decision is final: a rejected change can't be approved later.
- Back on the CI, edit a field and save. Open its **History** tab: old value, new value, who, when.
- Open **Audit Trail**. Filter by **Kind** to show that CI types, workflows, tickets, users and settings are recorded too. Secrets only ever show as "(hidden)".

## 4. Roles and tenants (4 min)

- Switch to **Sreymom Ly (CI Owner)**. They can edit only the CIs they own, and licenses that cover only their CIs. On **Baselines & Drift** there is no Accept button for them: only an approver can accept drift into the approved baseline.
- Switch to **Rithy Meas (Read-only)**. Edit buttons are gone, and a save would be refused anyway.
- Switch to **Vannak Heng (Helpdesk, Head Office)**. The tenant switcher offers only Head Office ("All tenants" there means all of theirs), and lists, search, notifications and people show only Head Office data. As the admin, the same pages show both tenants, and the header switcher can narrow to one.
- Switch back to **Sokha Chan (Admin)**. Open **Users & Roles** to show per-CI-type permissions and each user's tenants.

## 5. Getting data in (3 min)

- Open **Import / Export**. Choose **Try sample data**, then **Check the data**: three rows are ready and three have deliberate errors (an invalid IP, a missing name, an unknown type).
- Mention **Discovery Scans** and **Reconciliation**: found devices are merged with care, and conflicts are resolved by a person.
- Export the CI list to CSV. Values a spreadsheet would run as formulas are guarded, and re-importing the file gives back the original values.

## 6. Close (2 min)

- **Data Quality** and **Governance Center** for ongoing ownership and compliance.
- **Guide** has a step-by-step tutorial for every page. **Settings** switches the language to Khmer.
- Questions.

## Avoid during the demo

- **Editing a seeded license as the CI Owner.** None of the demo licenses covers only that user's CIs, so the CI Owner can't open them. That's correct, but it looks like a fault on stage.
- **Khmer and the "change was undone" message.** Three such messages are still English in Khmer mode, by decision.
- **Simulated errors.** If simulated errors are on in **Settings**, some saves fail and get undone on purpose. **Reset demo data** switches them off.

## If something goes wrong

- A page looks wrong or data is in a strange state: **Settings → Reset demo data**.
- A save is refused: check the role in the user menu. Most refusals are the permission rules working.
