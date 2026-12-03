# Запасной локальный сервер на PowerShell: работает в Windows без установки Python и Node.js.
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$types = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.mjs'='text/javascript; charset=utf-8'; '.json'='application/json'; '.css'='text/css; charset=utf-8'; '.png'='image/png'; '.jpg'='image/jpeg'; '.webp'='image/webp'; '.glb'='model/gltf-binary'; '.md'='text/plain; charset=utf-8'; '.svg'='image/svg+xml' }
$port = 8080
$listener = $null
while ($port -lt 8100) {
  try { $listener = New-Object System.Net.HttpListener; $listener.Prefixes.Add("http://localhost:$port/"); $listener.Start(); break }
  catch { $listener = $null; $port++ }
}
if (-not $listener) { Write-Host 'Не нашлось свободного порта'; exit 1 }
$url = "http://localhost:$port/"
Write-Host "Игра открыта по адресу $url"
Write-Host 'Чтобы остановить, закройте это окно.'
Start-Process $url
while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  try {
    $rel = [System.Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath)
    if ($rel.EndsWith('/')) { $rel += 'index.html' }
    $file = [System.IO.Path]::GetFullPath((Join-Path $root $rel.TrimStart('/')))
    if ($file.StartsWith($root) -and (Test-Path $file -PathType Leaf)) {
      $bytes = [System.IO.File]::ReadAllBytes($file)
      $ext = [System.IO.Path]::GetExtension($file).ToLower()
      if ($types.ContainsKey($ext)) { $ctx.Response.ContentType = $types[$ext] } else { $ctx.Response.ContentType = 'application/octet-stream' }
      $ctx.Response.Headers.Add('Cache-Control', 'no-store')
      $ctx.Response.ContentLength64 = $bytes.Length
      $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    } else { $ctx.Response.StatusCode = 404 }
  } catch { } finally { try { $ctx.Response.Close() } catch { } }
}
