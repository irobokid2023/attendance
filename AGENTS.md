<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Drive storage usage must batch parent folders into bounded list requests, cap concurrent connector calls, cache results briefly, and load independently to reduce rate limits and edge-function idle timeouts.
- Keep unfinished marking workflows in user-scoped browser drafts and restore them before fetched records overwrite local edits, so backgrounded or restarted apps can recover unsaved work.
- Dashboard and Analytics use dedicated security-invoker summary functions and user-scoped query caching; do not fetch raw attendance history for reporting totals, so report loading remains bounded without changing marking-page loaders.
- RLS policies must call role helpers as `(SELECT public.has_role(...))` / `(SELECT public.has_any_role(...))` so they run once per query, not per row, keeping large-table reads under the statement timeout.
- Classes and Schools share in-flight session-count loads and the session-limit comparison helper, so highlights use the same existing date/topic counts without duplicate concurrent history scans.
- Paginate class session history by descending attendance date with an ID tie-breaker so tentative last dates retain the latest actual session when planned totals are exceeded.
- Analytics media totals use an isolated admin-only metadata summary with bounded Drive folder batches, shared in-flight scans, a deadline and short caching; this avoids changing upload logic or reading file contents for reporting.
- Analytics class progress uses an admin-only security-invoker summary and the existing tentative-date helper; Attendance remaining sessions reuse its selected-class counts to avoid additional history reads.
