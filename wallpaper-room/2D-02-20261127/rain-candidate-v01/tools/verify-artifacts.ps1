$ErrorActionPreference='Stop'
$candidate=Split-Path -Parent $PSScriptRoot
Add-Type -AssemblyName System.Drawing
function Read-Effect($file,$maskFile){
 $image=[Drawing.Bitmap]::FromFile($file);$mask=[Drawing.Bitmap]::FromFile($maskFile);$nonzero=0;$outside=0;$far=0;$edgeAlpha=0
 for($y=0;$y -lt $image.Height;$y++){for($x=0;$x -lt $image.Width;$x++){$alpha=$image.GetPixel($x,$y).A;if($alpha -gt 0){$nonzero++;if($mask.GetPixel($x,$y).A -eq 0){$outside++;$edgeAlpha=[Math]::Max($edgeAlpha,$alpha);$near=$false;foreach($dy in @(-1,0,1)){foreach($dx in @(-1,0,1)){$nx=$x+$dx;$ny=$y+$dy;if($nx -ge 0 -and $nx -lt $mask.Width -and $ny -ge 0 -and $ny -lt $mask.Height -and $mask.GetPixel($nx,$ny).A -gt 0){$near=$true}}};if(-not $near){$far++}}}}}
 $v=@{width=$image.Width;height=$image.Height;nonzeroAlphaPixels=$nonzero;resamplingEdgePixels=$outside;edgeMaxAlpha=$edgeAlpha;unmaskedPixelsFartherThanOnePixel=$far};$image.Dispose();$mask.Dispose();return $v
}
function Compare-Region($a,$b,$x,$y,$width,$height){
 $first=[Drawing.Bitmap]::FromFile($a);$last=[Drawing.Bitmap]::FromFile($b);$scale=[Math]::Max($first.Width/1672.0,$first.Height/941.0);$ox=($first.Width-1672*$scale)/2;$oy=($first.Height-941*$scale)/2;$n=0
 for($py=[int][Math]::Round($y*$scale+$oy);$py -lt [int][Math]::Round(($y+$height)*$scale+$oy);$py++){for($px=[int][Math]::Round($x*$scale+$ox);$px -lt [int][Math]::Round(($x+$width)*$scale+$ox);$px++){if($first.GetPixel($px,$py).ToArgb() -ne $last.GetPixel($px,$py).ToArgb()){$n++}}}
 $first.Dispose();$last.Dispose();return $n
}
$effects=@();for($i=0;$i -lt 4;$i++){$effects+=@{state=$i;pixels=(Read-Effect "$candidate\evidence\effect-$i.png" "$candidate\evidence\window-mask.png")}}
$zero="$candidate\evidence\01-no-rain.png";$heavy="$candidate\evidence\04-heavy-rain.png"
$unchangedRegions=@{
 leftWarmLamp=(Compare-Region $zero $heavy 190 300 15 15)
 rightWarmLamp=(Compare-Region $zero $heavy 1340 290 20 20)
 windowWood=(Compare-Region $zero $heavy 980 110 6 20)
 curtain=(Compare-Region $zero $heavy 1205 180 12 20)
 windowFlowers=(Compare-Region $zero $heavy 1085 240 3 3)
}
$manifest=Get-Content -LiteralPath "$candidate\source-manifest.json" -Raw -Encoding UTF8|ConvertFrom-Json
$originalFiles=@{};foreach($p in $manifest.hashes.PSObject.Properties){$originalFiles[$p.Name]=((Get-FileHash -LiteralPath (Join-Path $manifest.source $p.Name) -Algorithm SHA256).Hash.ToLowerInvariant() -eq $p.Value)}
$result=@{at=(Get-Date).ToString('o');effects=$effects;staticRegionChangedPixels=$unchangedRegions;originalFilesUnchanged=$originalFiles}
$result|ConvertTo-Json -Depth 6|Set-Content -LiteralPath "$candidate\evidence\artifact-checks.json" -Encoding UTF8
$result|ConvertTo-Json -Depth 6 -Compress|Write-Output
$images=@('01-no-rain.png','02-light-rain.png','03-moderate-rain.png','04-heavy-rain.png')
$labels=@('0 mm/h','1.5 mm/h','8 mm/h','30 mm/h')
$board=New-Object Drawing.Bitmap 1200,728;$g=[Drawing.Graphics]::FromImage($board);$g.Clear([Drawing.Color]::FromArgb(248,242,247));$g.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic;$font=New-Object Drawing.Font 'Arial',14
for($i=0;$i -lt 4;$i++){$x=($i%2)*600;$y=[Math]::Floor($i/2)*364;$im=[Drawing.Image]::FromFile("$candidate\evidence\$($images[$i])");$g.DrawString($labels[$i],$font,[Drawing.Brushes]::DimGray,$x+12,$y+5);$g.DrawImage($im,(New-Object Drawing.Rectangle $x,($y+28),600,336));$im.Dispose()}
$board.Save("$candidate\evidence\00-four-states.png");$font.Dispose();$g.Dispose();$board.Dispose()
if($originalFiles.Values -contains $false){throw 'Original project changed'}
if($effects[0].pixels.nonzeroAlphaPixels -ne 0){throw 'Zero rain is not transparent'}
if(($effects|Where-Object {$_.pixels.unmaskedPixelsFartherThanOnePixel -gt 0}).Count){throw 'Effect escaped mask'}
if(($unchangedRegions.Values|Where-Object {$_ -ne 0}).Count){throw 'Static room region changed'}
