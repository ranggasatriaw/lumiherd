#!/bin/sh
# Lumiherd's optional Claude Code status line (Options › Session footers › Claude Code;
# off unless you turn it on). It shows a line under the prompt: model and effort,
# context used, how long the prompt cache lasts (a red "exp." once it's out), and
# the 5-hour and weekly limits as coloured percents with time to reset. It also
# saves those limits (~/.cache/lumiherd/usage/claude.json), or that it's billed by
# use, for Lumiherd's usage rows: Claude Code gives them to nothing else. Agent details don't need it (claude-info.py reads Claude Code's
# own files). Needs jq.
in=$(cat)
# When the prompt cache runs out (seconds since 1970): the last reply's time plus
# its cache lifetime (1 hour or 5 minutes, from what the last write used).
cache=null last=null
tp=$(printf '%s' "$in" | jq -r --argjson cache "$cache" '.transcript_path // empty')
if [ -f "$tp" ]; then
  cache=$(tail -n 400 "$tp" | jq -sc '[.[] | select(.type == "assistant" and .message.usage)]
    | if length == 0 then null else
        (last.timestamp | sub("\\.[0-9]+Z$"; "Z") | fromdate) as $at
        | ([.[].message.usage.cache_creation // {}
            | if (.ephemeral_1h_input_tokens // 0) > 0 then 3600
              elif (.ephemeral_5m_input_tokens // 0) > 0 then 300 else empty end] | last // 300) as $ttl
        | $at + $ttl end' 2>/dev/null) || cache=null
  [ -n "$cache" ] || cache=null
  # When this Claude Code last replied (seconds), which is how old its limits are.
  # Only replies got in a terminal: with the session open in Claude Desktop too,
  # Desktop's go in the same transcript, but not its limits to this one.
  last=$(tail -n 400 "$tp" | jq -sc '[.[] | select(.type == "assistant" and (.entrypoint // "cli") == "cli")]
    | if length == 0 then null else last.timestamp | sub("\\.[0-9]+Z$"; "Z") | fromdate end' 2>/dev/null) || last=null
  [ -n "$last" ] || last=null
fi
# Claude's limits for the sidebar's usage section (lumiherd-usage), when it has them.
u="$HOME/.cache/lumiherd/usage"; mkdir -p "$u"
# Claude billed by use (a cloud, an API key) has no plan limits: say which, and the
# usage rows work out its cost (lumiherd-usage's api-cost.py).
api=
case "${CLAUDE_CODE_USE_BEDROCK:-}" in ""|0|false) ;; *) api=Bedrock ;; esac
case "${CLAUDE_CODE_USE_VERTEX:-}" in ""|0|false) ;; *) api=Vertex ;; esac
case "${CLAUDE_CODE_USE_FOUNDRY:-}" in ""|0|false) ;; *) api=Foundry ;; esac
[ -n "$api" ] || ! printf '%s' "$in" | jq -e '.model.id // "" | test("(^|[.:/])anthropic\\.|arn:aws:bedrock")' >/dev/null 2>&1 || api=Bedrock
# An API key: billed by use. Without one, no limits isn't enough: a resumed session
# has the old cost but no limits until its next reply. So only when Claude isn't
# signed in to a plan (no oauthAccount in ~/.claude.json) either.
[ -n "$api" ] || [ -z "${ANTHROPIC_API_KEY:-}${ANTHROPIC_AUTH_TOKEN:-}" ] || api=API
[ -n "$api" ] || jq -e 'has("oauthAccount")' "$HOME/.claude.json" >/dev/null 2>&1 \
  || ! printf '%s' "$in" | jq -e '.rate_limits == null and (.cost.total_cost_usd // 0) > 0' >/dev/null 2>&1 || api=API
[ -z "$api" ] || printf '{"at":%s,"api":"%s"}\n' "$(date +%s)" "$api" > "$u/claude.json"
# Every session saves here, each with the limits of its own last reply: one that
# sits idle still has last hour's, and would put them back every time its line is
# drawn. So each is saved with when its session last replied (as_of), and is only
# replaced by one further on: a later window, or the same window (resets within a
# minute of it) from a reply no older. Not by more used: a limit reset by hand goes
# down in its window. One this session doesn't have stays while its window runs.
# One session at a time reads and writes it (the others skip this turn: their
# line is drawn again in a few seconds); a lock left by one cut short goes a minute on.
lock="$u/claude.json.lock"
find "$lock" -maxdepth 0 -mmin +1 -exec rmdir {} + 2>/dev/null
if mkdir "$lock" 2>/dev/null; then
  trap 'rmdir "$lock" 2>/dev/null' EXIT
  trap 'exit 1' HUP INT TERM
  # A run stopped between its write and its mv (Windows, where sh is slow and Claude
  # Code ends a line still drawing when the next is due) leaves its temp file behind.
  find "$u" -maxdepth 1 -name 'claude.json.[0-9]*' -mmin +1 -exec rm -f {} + 2>/dev/null
  old=$(jq -c 'select(type == "object")' "$u/claude.json" 2>/dev/null) || old=
  [ -n "$old" ] || old=null
  printf '%s' "$in" | jq -ce --argjson old "$old" --argjson last "$last" '
    # $last null (no transcript to tell): as an old reply, behind any that says when.
    def further($new; $was):
      if ($new | type) != "object" then (if ($was | type) == "object" and ($was.resets_at // 0) > now then $was else null end)
      else ($new + {as_of: ($last // 0)}) as $new
      | if ($was | type) != "object" or ($was.resets_at // 0) <= now then $new
        elif ($new.resets_at // 0) > ($was.resets_at // 0) + 60 then $new
        elif ($new.resets_at // 0) < ($was.resets_at // 0) - 60 then $was
        elif $new.as_of >= ($was.as_of // 0) then $new
        else $was end
      end;
    select(.rate_limits != null)
    | {at: (now | floor), five_hour: further(.rate_limits.five_hour; $old.five_hour), seven_day: further(.rate_limits.seven_day; $old.seven_day)}' \
    > "$u/claude.json.$$" 2>/dev/null && mv "$u/claude.json.$$" "$u/claude.json" || rm -f "$u/claude.json.$$"
  rmdir "$lock" 2>/dev/null; trap - EXIT
fi
# The line shows the limits as saved (the latest any session has seen), not
# this session's own, which may be an hour old.
saved=$(jq -c 'select(type == "object" and (has("api") | not))' "$u/claude.json" 2>/dev/null) || saved=
[ -n "$saved" ] || saved=null
printf '%s' "$in" | jq -r --argjson cache "$cache" --argjson saved "$saved" '
  def left: (. - now) as $s | if $s <= 0 then "now"
    elif $s < 3600 then "\($s / 60 | floor)m"
    elif $s < 86400 then "\($s / 3600 | floor)h \($s % 3600 / 60 | floor)m"
    else "\($s / 86400 | floor)d \($s % 86400 / 3600 | floor)h" end;
  def pct: (if . >= 80 then "31" elif . >= 50 then "33" else "32" end) as $c
    | "\u001b[\($c)m\(round)%\u001b[0m";
  def tokens: if . >= 1000000 then "\(. / 100000 | round / 10)M" | sub("\\.0M$"; "M")
    elif . >= 1000 then "\(. / 1000 | round)k" else "\(.)" end;
  def dim: "\u001b[2m\(.)\u001b[0m";
  # A limit: its label, the used % coloured, and the time to reset dimmed.
  def show($name): "\($name) \(.used_percentage | pct) " + ("· \(.resets_at | left)" | dim);
  [ ([.model.display_name, .effort.level] | map(select(. != null)) | join(" · ") | select(. != "")),
    (.context_window | select(.used_percentage != null)
      | "context \(.used_percentage | pct) "
        + ("(\((.current_usage | (.input_tokens // 0) + (.cache_creation_input_tokens // 0) + (.cache_read_input_tokens // 0)) | tokens)/\(.context_window_size | tokens))" | dim)),
    ($cache | select(. != null) | if . > now then "cache " + ("\(left)" | dim) else "cache \u001b[31mexp.\u001b[0m" end),
    (select(.rate_limits != null) | ($saved.five_hour // .rate_limits.five_hour) // empty | select((.resets_at // 0) > now) | show("5h")),
    (select(.rate_limits != null) | ($saved.seven_day // .rate_limits.seven_day) // empty | select((.resets_at // 0) > now) | show("week")) ]
  | join("   ")'
