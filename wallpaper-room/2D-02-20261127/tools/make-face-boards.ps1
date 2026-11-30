Add-Type -AssemblyName System.Drawing
$out=Join-Path (Split-Path -Parent $PSScriptRoot) 'evidence'
function New-Board($items,$name){
 $rows=[Math]::Ceiling($items.Count/2);$bitmap=New-Object Drawing.Bitmap 1040,([int](450*$rows));$graphics=[Drawing.Graphics]::FromImage($bitmap)
 $graphics.Clear([Drawing.Color]::FromArgb(249,246,248));$graphics.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
 $font=New-Object Drawing.Font 'Microsoft YaHei',20;$brush=New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(69,48,65))
 for($i=0;$i -lt $items.Count;$i++){
  $x=($i%2)*520;$y=[Math]::Floor($i/2)*450;$source=[Drawing.Image]::FromFile((Join-Path $out ('C-Lively-'+$items[$i][0]+'.png')))
  $dest=New-Object Drawing.Rectangle ([int]($x+15)),([int]($y+55)),490,365
  $graphics.DrawImage($source,$dest,220,55,145,125,[Drawing.GraphicsUnit]::Pixel);$source.Dispose()
  $graphics.DrawString($items[$i][1],$font,$brush,([single]($x+18)),([single]($y+12)))
 }
 $small=New-Object Drawing.Font 'Microsoft YaHei',12;$graphics.DrawString('实际 Lively 截图，仅裁切排版，未重绘五官。',$small,$brush,18,([single]($bitmap.Height-27)))
 $bitmap.Save((Join-Path $out $name),[Drawing.Imaging.ImageFormat]::Png);$small.Dispose();$font.Dispose();$brush.Dispose();$graphics.Dispose();$bitmap.Dispose()
}
New-Board @(@('neutral','自然状态'),@('smile','温柔微笑'),@('thinking','疑惑思考'),@('wry','无奈不满')) 'C-四种表情对照.png'
New-Board @(@('viewer','看向你'),@('book','看向书本')) 'C-视线对照.png'
