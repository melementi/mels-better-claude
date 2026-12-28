#Requires -Version 7.3
<#
How long Claude Code takes from its first debug line until a mod's hooks module is loaded.

  .\scripts\startup.ps1 -Plugin <dir>[,<dir>...] [-Runs 10]

Each dir is a case of its own; dirs joined by ';' are loaded together as one case. The cases take turns and no two `claude` run at once. The run is `claude -p "/cost"`,
which makes no model request. Start it from PowerShell: Git Bash turns /cost into a path, which is sent as a prompt.
A temporary CLAUDE_CONFIG_DIR leaves out the installed plugins and the user's settings; /cost needs no sign-in there.
#>
param(
    [Parameter(Mandatory)][string[]]$Plugin,
    [int]$Runs = 10
)
$ErrorActionPreference = 'Stop'

$cases = foreach ($group in $Plugin) {
    $full = @($group -split ';' | ForEach-Object { (Resolve-Path $_).Path })
    [pscustomobject]@{
        Dirs  = $full
        Dir   = $full -join ';'
        Names = @($full | ForEach-Object { (Get-Content (Join-Path $_ '.claude-plugin/plugin.json') -Raw | ConvertFrom-Json).name })
        Total = [System.Collections.Generic.List[double]]::new()
        Own   = [System.Collections.Generic.List[double]]::new()
    }
}

$work = Join-Path ([IO.Path]::GetTempPath()) "mod-startup-$PID"
$config = Join-Path $work 'config'
$cwd = Join-Path $work 'cwd'
New-Item -ItemType Directory -Force $config, $cwd | Out-Null

# a session this is started from must not lend the measured one its settings
$held = @{}
Get-ChildItem env: | Where-Object Name -Match '^(CLAUDE|ANTHROPIC)' | ForEach-Object { $held[$_.Name] = $_.Value }

function Measure-Start($case) {
    $log = Join-Path $work 'debug.log'
    # --debug-file appends
    Remove-Item $log -ErrorAction SilentlyContinue
    $dirs = @($case.Dirs | ForEach-Object { '--plugin-dir'; $_ })
    $said = claude -p '/cost' --debug-file $log @dirs --strict-mcp-config --mcp-config '{"mcpServers":{}}' 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0 -or $said -notmatch '0 input, 0 output') {
        throw "/cost did not print an unused session's usage, so it may have been sent as a prompt. Stopped. It said:`n$said"
    }
    $lines = Get-Content $log
    $at = { param($line) [datetimeoffset]::Parse($line.Split(' ')[0], [cultureinfo]::InvariantCulture) }
    $loaded = @($lines -match '\] hooks module \S+ loaded ')
    # an installed copy beside the one from --plugin-dir has a line of its own: the @inline one is measured
    $mine = @(foreach ($name in $case.Names) {
        $found = @($loaded -match "\] hooks module $([regex]::Escape($name))@inline loaded ")
        if ($found.Count -ne 1) { throw "no load line for $name@inline in the log of $($case.Dir)" }
        [array]::IndexOf($loaded, $found[0])
    }) | Sort-Object
    # with two mods: to the later one's line, and from the module before the earlier one
    $last = $loaded[@($mine)[-1]]
    $first = @($mine)[0]
    $before = if ($first -gt 0) { $loaded[$first - 1] } else { $lines[0] }
    [pscustomobject]@{
        Total = ((& $at $last) - (& $at $lines[0])).TotalMilliseconds
        Own   = ((& $at $last) - (& $at $before)).TotalMilliseconds
    }
}

function Format-Spread($values) {
    $sorted = @($values | Sort-Object)
    $n = $sorted.Count
    $median = ($sorted[[math]::Floor(($n - 1) / 2)] + $sorted[[math]::Floor($n / 2)]) / 2
    "median $median ms (range $($sorted[0]) to $($sorted[-1]))"
}

Push-Location $cwd
try {
    foreach ($name in $held.Keys) { Remove-Item "env:$name" }
    $env:CLAUDE_CONFIG_DIR = $config
    # the first run writes the new config folder and warms the disk cache: not counted
    foreach ($case in $cases) { Measure-Start $case | Out-Null }
    for ($i = 1; $i -le $Runs; $i++) {
        foreach ($case in $cases) {
            $r = Measure-Start $case
            $case.Total.Add($r.Total)
            $case.Own.Add($r.Own)
            Write-Host "run $i $($case.Dir): $($r.Total) ms, $($r.Own) ms after the module before"
        }
    }
    "$(claude --version), $Runs runs a case"
    foreach ($case in $cases) {
        "$($case.Names -join ' + ') from $($case.Dir)"
        "  first debug line to loaded:   $(Format-Spread $case.Total)"
        "  module before it to loaded:   $(Format-Spread $case.Own)"
    }
}
finally {
    Pop-Location
    Remove-Item env:CLAUDE_CONFIG_DIR -ErrorAction SilentlyContinue
    foreach ($name in $held.Keys) { Set-Item "env:$name" $held[$name] }
    Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
}
