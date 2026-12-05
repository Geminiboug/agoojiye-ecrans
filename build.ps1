# Construit l'APK sans Gradle : aapt2 + javac + d8 + apksigner (SDK Android déjà installé sur ce PC).
#   .\build.ps1                       -> build\agj-ecrans.apk (version 1.0.0, code 1)
#   .\build.ps1 -Name 1.1.0 -Code 2   -> nouvelle version à publier par mise à jour
param([string]$Name = "1.0.0", [int]$Code = 1, [string]$UpdateUrl = "", [string]$Vehicle = "")
$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
Set-Location $root
$sdk = Join-Path $env:LOCALAPPDATA "Android\Sdk"
$bt = Join-Path $sdk "build-tools\36.0.0"
$jar = Join-Path $sdk "platforms\android-37.0\android.jar"
$b = Join-Path $root "build"
if (Test-Path $b) { Remove-Item $b -Recurse -Force }
New-Item -ItemType Directory -Force "$b\res", "$b\classes", "$b\dex", "$b\assets" | Out-Null

# clés : la clé de flotte (mises à jour) et la clé de signature de l'APK
if (-not (Test-Path "keys\fleet.key")) { java tools\Fleet.java genkey }
if (-not (Test-Path "keys\agj-release.jks")) {
    $pw = -join ((48..57) + (97..122) | Get-Random -Count 24 | ForEach-Object { [char]$_ })
    Set-Content "keys\ks.pass" $pw -NoNewline
    keytool -genkeypair -keystore keys\agj-release.jks -storepass $pw -keypass $pw -alias agj -keyalg RSA -keysize 3072 -validity 36500 -dname "CN=AGOOJIYE Mobility, O=AGOOJIYE, C=BJ"
    Write-Host "Clé de signature créée : SAUVEGARDEZ keys\ (sans elle, aucune mise à jour de l'APK ne s'installera sur les tablettes)." -ForegroundColor Yellow
}
$pass = Get-Content "keys\ks.pass" -Raw

# ressources + assets
Copy-Item -Recurse "app\res" "$b\res_src"
Copy-Item -Recurse "ui" "$b\assets\ui"
Set-Content "$b\assets\ui\version.txt" $Name -NoNewline
Copy-Item "keys\fleet.pub" "$b\assets\pubkey.txt"
# réglages par défaut intégrés (adresse des mises à jour, numéro de véhicule)
$def = @{}
if ($UpdateUrl) { $def["updateUrl"] = $UpdateUrl }
if ($Vehicle) { $def["vehicle"] = $Vehicle }
[System.IO.File]::WriteAllText("$b\assets\defaults.json", ($def | ConvertTo-Json -Compress))
& "$bt\aapt2.exe" compile --dir "$b\res_src" -o "$b\res.zip"
& "$bt\aapt2.exe" link -o "$b\base.apk" -I $jar --manifest app\AndroidManifest.xml -R "$b\res.zip" --version-code $Code --version-name $Name --min-sdk-version 24 --target-sdk-version 34
if ($LASTEXITCODE -ne 0) { throw "aapt2 link a échoué" }

# code Java -> dex
$src = Get-ChildItem "app\java" -Recurse -Filter *.java | ForEach-Object { $_.FullName }
javac --release 11 -encoding UTF-8 -Xlint:-options -cp $jar -d "$b\classes" $src
if ($LASTEXITCODE -ne 0) { throw "javac a échoué" }
$cls = Get-ChildItem "$b\classes" -Recurse -Filter *.class | ForEach-Object { $_.FullName }
& "$bt\d8.bat" --lib $jar --release --min-api 24 --output "$b\dex" $cls
if ($LASTEXITCODE -ne 0) { throw "d8 a échoué" }
# ajout du dex et des assets avec des chemins en « / » (aapt2 sous Windows écrirait des « \ »)
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$zf = [System.IO.Compression.ZipFile]::Open("$b\base.apk", "Update")
[void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zf, "$b\dex\classes.dex", "classes.dex")
$ar = (Resolve-Path "$b\assets").Path.TrimEnd('\') + '\'
Get-ChildItem "$b\assets" -Recurse -File | ForEach-Object {
    $rel = $_.FullName.Substring($ar.Length).Replace('\', '/')
    [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zf, $_.FullName, "assets/$rel")
}
$zf.Dispose()

# alignement + signature
& "$bt\zipalign.exe" -f -p 4 "$b\base.apk" "$b\aligned.apk"
& "$bt\apksigner.bat" sign --ks keys\agj-release.jks --ks-pass "pass:$pass" --key-pass "pass:$pass" --ks-key-alias agj --out "$b\agj-ecrans.apk" "$b\aligned.apk"
if ($LASTEXITCODE -ne 0) { throw "apksigner a échoué" }
& "$bt\apksigner.bat" verify "$b\agj-ecrans.apk"
Write-Host "APK prêt : $b\agj-ecrans.apk (version $Name, code $Code)" -ForegroundColor Green
