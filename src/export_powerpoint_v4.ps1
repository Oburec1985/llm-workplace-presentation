param([string]$DeckPath = '')
$ErrorActionPreference = 'Stop'
$deckProject = Split-Path -Parent $PSScriptRoot
if (-not $DeckPath) { $DeckPath = Join-Path $deckProject 'output\LLM_workplace_Agrav_v4.pptx' }
$deckFile = (Resolve-Path -LiteralPath $DeckPath).Path
$deckRender = Join-Path $deckProject '.build-v4\powerpoint'
$deckPdf = [IO.Path]::ChangeExtension($deckFile, '.pdf')
[void][IO.Directory]::CreateDirectory($deckRender)
$deckApp = $null
$deckPresentation = $null
try {
    $deckApp = New-Object -ComObject PowerPoint.Application
    $deckPresentation = $deckApp.Presentations.Open($deckFile, -1, 0, 0)
    $deckPresentation.Export($deckRender, 'PNG', 1280, 720)
    $deckPresentation.SaveAs($deckPdf, 32)
    $deckReport = [ordered]@{
        slides = $deckPresentation.Slides.Count
        source = $deckFile
        pdf = $deckPdf
        renderer = 'Microsoft PowerPoint'
        textOverflow = @()
    }
    foreach ($deckSlide in $deckPresentation.Slides) {
        foreach ($deckShape in $deckSlide.Shapes) {
            if ($deckShape.HasTextFrame -eq -1 -and $deckShape.TextFrame.HasText -eq -1) {
                $deckBounds = $deckShape.TextFrame.TextRange
                if ($deckBounds.BoundHeight -gt ($deckShape.Height + 2)) {
                    $deckReport.textOverflow += [ordered]@{slide=$deckSlide.SlideIndex; shape=$deckShape.Name; textHeight=$deckBounds.BoundHeight; shapeHeight=$deckShape.Height}
                }
            }
        }
    }
    $deckJson = $deckReport | ConvertTo-Json -Depth 6
    [IO.File]::WriteAllText((Join-Path $deckProject '.build-v4\powerpoint-validation.json'), $deckJson, [Text.UTF8Encoding]::new($false))
    Write-Output $deckJson
} finally {
    if ($null -ne $deckPresentation) {
        $deckPresentation.Saved = -1
        $deckPresentation.Close()
        [void][Runtime.InteropServices.Marshal]::ReleaseComObject($deckPresentation)
    }
    if ($null -ne $deckApp) {
        # Leave other presentations and the user's active application alone.
        if ($deckApp.Presentations.Count -eq 0) { $deckApp.Quit() }
        [void][Runtime.InteropServices.Marshal]::ReleaseComObject($deckApp)
    }
}
