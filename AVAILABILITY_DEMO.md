# Month-first availability demo

Local-only preview: http://localhost:3092/demo-izin. Branch: codex/availability-flow-demo. This is a reviewable interaction prototype; the current production form, member accounts and database are unchanged.

Flow: month first, then one of full-month OFF, selected-Sunday OFF, or limited worship hours. Limited hours are configured independently for each selected Sunday, using location plus multiple time bands. Optional custom sessions preserve exact IR choices across locations.

Bands are explicit: morning = IR 1/2 at MOI/Tamsir; afternoon = MOI IR 3; evening = MOI IR 4 or Tamsir IR 3. Tamsir has no afternoon option. Unselected Sundays acquire no new restriction.

The initial AYU example uses December 6, 2026 at MOI (afternoon + evening, IR 3/4), and December 20 at all locations (morning, IR 1/2 at both). Use Isi Contoh Ayu or Mulai dari Kosong. Coba Simpan Pengajuan validates and adds a simulation summary to browser memory only; refresh clears it. No API/database request is made by the form. The route returns not-found unless FRAME_LOCAL_PREVIEW=yes and is not published to production.

Run: npm run build -- --webpack, then FRAME_LOCAL_PREVIEW=yes node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3092. Test mapping/validation: node --import tsx --test availability-flow.test.ts.

Verified: TypeScript/optimized webpack build; three meaningful mapping and validation tests; browser simulation save of AYU's two different weeks; full-month OFF with empty note; multiple-Sunday OFF; Tamsir afternoon hiding without affecting another week; custom IR selection display; missing-week validation; and 390px viewport without document overflow. The demo requires no credentials and no database.

## Mixed weekly requests
Each selected Sunday has its own OFF / limited-hours choice. The Ayu seed now combines Dec 6 morning, Dec 13 afternoon + evening, and Dec 27 full-day OFF in one weekly submission. Dec 20 is unchanged. OFF hides time/location controls and submits no sessions; switching back preserves the in-progress choices. This remains a local-only simulation.

The request picker now has only two options: full-month OFF, or “Atur OFF & Jam Ibadah per Minggu”. Weekly cards offer “Hanya bisa jam ibadah tertentu” and “OFF seharian”.
