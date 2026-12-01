$ErrorActionPreference = "Stop"
$BaseUrl = "http://127.0.0.1:8787"
$Session = New-Object Microsoft.PowerShell.Commands.WebRequestSession

Write-Host "1. Checking /healthz and SSR pages..."
$health = Invoke-RestMethod -Uri "$BaseUrl/healthz"
if ($health.status -ne "ok") { throw "Healthcheck failed" }
foreach ($route in @("/", "/projects", "/login", "/signup", "/sitemap.xml", "/api/v1/openapi.json")) {
  $resp = Invoke-WebRequest -Uri "$BaseUrl$route" -UseBasicParsing
  Write-Host "  GET $route -> $($resp.StatusCode)"
}

Write-Host "2. Fetching CSRF token..."
$initResp = Invoke-WebRequest -Uri "$BaseUrl/projects" -WebSession $Session -UseBasicParsing
$csrfCookie = $Session.Cookies.GetCookies($BaseUrl) | Where-Object { $_.Name -like "*ghost_csrf" } | Select-Object -First 1
if (-not $csrfCookie) { throw "CSRF cookie not set" }
$csrfToken = $csrfCookie.Value
$headers = @{
  "Content-Type"     = "application/json"
  "X-Requested-With" = "XMLHttpRequest"
  "x-csrf-token"     = $csrfToken
}

Write-Host "3. Signing up test user..."
$suffix = [Guid]::NewGuid().ToString("N").Substring(0, 8)
$signupBody = @{
  username     = "dev_$suffix"
  display_name = "Dev $suffix"
  email        = "dev_$suffix@ghost.local"
  password     = "StrongPass!2026"
} | ConvertTo-Json

$signupRes = Invoke-RestMethod -Uri "$BaseUrl/api/v1/auth/signup" -Method Post -WebSession $Session -Headers $headers -Body $signupBody
Write-Host "  Created user: @$($signupRes.user.username)"

Write-Host "4. Creating & publishing project..."
$projBody = @{
  title        = "Edge Cache Probe $suffix"
  tagline      = "Low-latency edge cache probe for D1 and KV"
  description  = "# Edge Cache Probe`n`nVerified locally on **Cloudflare Workers**."
  category     = "developer-tools"
  version      = "1.0.0"
  visibility   = "public"
  status       = "published"
  tech_tags    = @("hono", "cloudflare-workers", "sqlite")
} | ConvertTo-Json

$createdProj = Invoke-RestMethod -Uri "$BaseUrl/api/v1/projects" -Method Post -WebSession $Session -Headers $headers -Body $projBody
$slug = $createdProj.project.slug
$projId = $createdProj.project.id
Write-Host "  Published project: /projects/$slug ($projId)"

Write-Host "5. Testing SSR detail, FTS search, like, bookmark, review & comment..."
$detailHtml = Invoke-WebRequest -Uri "$BaseUrl/projects/$slug" -WebSession $Session -UseBasicParsing
if ($detailHtml.StatusCode -ne 200) { throw "Project detail failed" }

$searchRes = Invoke-RestMethod -Uri "$BaseUrl/api/v1/projects?q=Probe" -WebSession $Session
if ($searchRes.items.Count -lt 1) { throw "FTS5 search returned no results" }

Invoke-RestMethod -Uri "$BaseUrl/api/v1/projects/$projId/like" -Method Post -WebSession $Session -Headers $headers | Out-Null
Invoke-RestMethod -Uri "$BaseUrl/api/v1/bookmarks/$projId/toggle" -Method Post -WebSession $Session -Headers $headers | Out-Null

$reviewBody = @{
  rating_usefulness   = 5
  rating_code_quality = 5
  rating_docs         = 4
  rating_support      = 5
  body                = "Clean edge architecture and fast local D1 execution."
} | ConvertTo-Json
Invoke-RestMethod -Uri "$BaseUrl/api/v1/projects/$projId/reviews" -Method Post -WebSession $Session -Headers $headers -Body $reviewBody | Out-Null

$commentBody = @{ body = "Tested end-to-end on local Wrangler." } | ConvertTo-Json
Invoke-RestMethod -Uri "$BaseUrl/api/v1/projects/$projId/comments" -Method Post -WebSession $Session -Headers $headers -Body $commentBody | Out-Null

Write-Host "6. Testing API key creation & cleanup..."
$keyBody = @{ name = "e2e-key-$suffix"; scopes = @("projects:read") } | ConvertTo-Json
$keyRes = Invoke-RestMethod -Uri "$BaseUrl/api/v1/keys" -Method Post -WebSession $Session -Headers $headers -Body $keyBody
if (-not $keyRes.api_key.StartsWith("ghost_pat_")) { throw "Unexpected API key format" }

Invoke-RestMethod -Uri "$BaseUrl/api/v1/projects/$projId" -Method Delete -WebSession $Session -Headers $headers | Out-Null
Invoke-RestMethod -Uri "$BaseUrl/api/v1/auth/logout" -Method Post -WebSession $Session -Headers $headers | Out-Null

Write-Host "ALL E2E CHECKS PASSED."