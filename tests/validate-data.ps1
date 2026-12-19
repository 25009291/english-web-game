<#
.SYNOPSIS
    Black-box data, schema, and static relative-path validator for Chibi Passport.
.DESCRIPTION
    Validates DATA_SCHEMA.json, data/manifest.json, data/cosmetics.json, and data/cities/singapore.json
    against DATA_SCHEMA.json + SPEC.md rules, and scans index.html, css/*, js/* for root-absolute paths.
#>
[CmdletBinding()]
param(
    [string]$RootDir = ''
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($RootDir)) {
    $RootDir = Split-Path -Parent $PSScriptRoot
}

$script:Failures = New-Object System.Collections.Generic.List[string]
$script:Warnings = New-Object System.Collections.Generic.List[string]
$script:PassedChecks = 0

function Add-Pass {
    param([string]$Message)
    $script:PassedChecks++
}

function Add-Fail {
    param([string]$Message)
    $script:Failures.Add($Message)
}

function Add-Warn {
    param([string]$Message)
    $script:Warnings.Add($Message)
}

function Assert-True {
    param(
        [bool]$Condition,
        [string]$Message
    )
    if ($Condition) {
        Add-Pass $Message
    } else {
        Add-Fail $Message
    }
}

function Read-JsonFile {
    param([string]$Path)
    if (-not (Test-Path -LiteralPath $Path)) {
        Add-Fail "Missing required file: $Path"
        return $null
    }
    try {
        $raw = Get-Content -LiteralPath $Path -Raw -Encoding UTF8
        return ($raw | ConvertFrom-Json)
    } catch {
        Add-Fail "Invalid JSON syntax in ${Path}: $($_.Exception.Message)"
        return $null
    }
}

function Get-PropNames {
    param($Obj)
    if ($null -eq $Obj) { return @() }
    return @($Obj.PSObject.Properties | ForEach-Object { $_.Name })
}

function Has-Prop {
    param($Obj, [string]$Name)
    if ($null -eq $Obj) { return $false }
    $names = Get-PropNames $Obj
    return ($names -ccontains $Name)
}

function Get-Prop {
    param($Obj, [string]$Name)
    if (-not (Has-Prop $Obj $Name)) { return $null }
    return $Obj.PSObject.Properties[$Name].Value
}

function Assert-ObjectShape {
    param(
        $Obj,
        [string]$Context,
        [string[]]$Required,
        [string[]]$Allowed,
        [bool]$StrictAdditional = $true
    )
    if ($null -eq $Obj -or ($Obj -is [string]) -or ($Obj -is [System.Array]) -or ($Obj -is [ValueType])) {
        Add-Fail "$Context must be a JSON object."
        return $false
    }
    $ok = $true
    $props = Get-PropNames $Obj
    foreach ($req in $Required) {
        if (-not ($props -ccontains $req)) {
            Add-Fail "$Context missing required property '$req'."
            $ok = $false
        }
    }
    if ($StrictAdditional) {
        foreach ($p in $props) {
            if (-not ($Allowed -ccontains $p)) {
                Add-Fail "$Context has disallowed additional property '$p' (additionalProperties: false)."
                $ok = $false
            }
        }
    }
    if ($ok) { Add-Pass "$Context shape" }
    return $ok
}

function Is-NonEmptyString {
    param($Val)
    return ($Val -is [string]) -and ($Val.Length -ge 1)
}

function Is-IntValue {
    param($Val)
    return ($Val -is [int]) -or ($Val -is [long])
}

function Is-NumberValue {
    param($Val)
    return ($Val -is [int]) -or ($Val -is [long]) -or ($Val -is [double]) -or ($Val -is [decimal])
}

Write-Host "=== Chibi Passport: Data & Static Path Validation ===" -ForegroundColor Cyan
Write-Host "Workspace: $RootDir"

$CefrLevels = @('A1', 'A2', 'B1', 'B2', 'C1')
$LocaleCodes = @('en-US', 'en-GB', 'en-AU', 'en-SG')
$PartsOfSpeech = @('noun', 'verb', 'adjective', 'adverb', 'phrase', 'idiom', 'expression')
$Skills = @('vocabulary', 'grammar', 'speaking', 'listening', 'pragmatics', 'collocation')
$SceneThemes = @('airport', 'transit', 'hotel', 'restaurant', 'shopping', 'hospital', 'conference', 'street')
$Slots = @('hat', 'outfit', 'accessory')

# 1. Validate DATA_SCHEMA.json
$schemaPath = Join-Path $RootDir 'DATA_SCHEMA.json'
$schema = Read-JsonFile $schemaPath
if ($null -ne $schema) {
    $defs = Get-Prop $schema '$defs'
    Assert-True ($null -ne $defs) "DATA_SCHEMA.json must define `$defs."
    if ($null -ne $defs) {
        foreach ($reqDef in @('CityPack', 'CosmeticsCatalog', 'SaveData', 'CustomVocabEntry', 'QuestionBase', 'SpeakingQuestion')) {
            Assert-True (Has-Prop $defs $reqDef) "DATA_SCHEMA.json `$defs must include '$reqDef'."
        }
        $saveDataDef = Get-Prop $defs 'SaveData'
        $saveProps = Get-Prop $saveDataDef 'properties'
        Assert-True (Has-Prop $saveProps 'customPhrasebook') "DATA_SCHEMA.json SaveData.properties must include optional 'customPhrasebook'."
        $saveReq = @(Get-Prop $saveDataDef 'required')
        Assert-True (-not ($saveReq -ccontains 'customPhrasebook')) "DATA_SCHEMA.json SaveData.required should NOT require 'customPhrasebook' (backwards compatibility)."
    }
}

# 2. Validate data/manifest.json
$manifestPath = Join-Path $RootDir 'data\manifest.json'
$manifest = Read-JsonFile $manifestPath
if ($null -ne $manifest) {
    Assert-True ((Get-Prop $manifest 'schemaVersion') -ceq '1.0.0') "manifest.json schemaVersion must be '1.0.0'."
    $cities = @(Get-Prop $manifest 'cities')
    Assert-True ($cities.Count -ge 5) "manifest.json must list all 5 roadmap cities (found $($cities.Count))."

    $expectedCities = @(
        @{ id = 'singapore'; order = 1; level = 'A1' },
        @{ id = 'sydney'; order = 2; level = 'A2' },
        @{ id = 'london'; order = 3; level = 'B1' },
        @{ id = 'new-york'; order = 4; level = 'B2' },
        @{ id = 'oxford'; order = 5; level = 'C1' }
    )
    foreach ($exp in $expectedCities) {
        $match = @($cities | Where-Object { (Get-Prop $_ 'cityId') -ceq $exp.id })
        Assert-True ($match.Count -eq 1) "manifest.json must contain city '$($exp.id)' exactly once."
        if ($match.Count -eq 1) {
            $c = $match[0]
            $isAvail = [bool](Get-Prop $c 'available')
            $isSoon = [bool](Get-Prop $c 'comingSoon')
            Assert-True ((Get-Prop $c 'level') -ceq $exp.level) "manifest city '$($exp.id)' level must be '$($exp.level)'."
            Assert-True ($isAvail -ne $isSoon) "manifest city '$($exp.id)' available ($isAvail) and comingSoon ($isSoon) must be opposite."
            $dp = Get-Prop $c 'dataPath'
            if ($isAvail) {
                Assert-True (($dp -is [string]) -and $dp.StartsWith('./data/')) "manifest city '$($exp.id)' dataPath must be relative './data/...', got '$dp'."
            } else {
                Assert-True ($null -eq $dp) "manifest upcoming city '$($exp.id)' dataPath must be null to prevent 404 fetches."
            }
        }
    }
}

# 3. Validate data/cosmetics.json
$cosmeticsPath = Join-Path $RootDir 'data\cosmetics.json'
$cosmetics = Read-JsonFile $cosmeticsPath
if ($null -ne $cosmetics) {
    Assert-ObjectShape -Obj $cosmetics -Context 'cosmetics.json' -Required @('schemaVersion', 'items') -Allowed @('schemaVersion', 'items') | Out-Null
    Assert-True ((Get-Prop $cosmetics 'schemaVersion') -ceq '1.0.0') "cosmetics.json schemaVersion must be '1.0.0'."
    $items = @(Get-Prop $cosmetics 'items')
    Assert-True ($items.Count -ge 14) "cosmetics.json must contain at least 14 items (found $($items.Count))."

    $cosmeticIds = New-Object System.Collections.Generic.HashSet[string]
    $starterFree = @('outfit_traveler_tee', 'hat_starter_cap', 'acc_starter_backpack')
    $idx = 0
    foreach ($item in $items) {
        $ctx = "cosmetics.json items[$idx]"
        Assert-ObjectShape -Obj $item -Context $ctx `
            -Required @('id', 'slot', 'nameVi', 'priceCoins', 'svgLayerId') `
            -Allowed @('id', 'slot', 'nameVi', 'descriptionVi', 'cityOrigin', 'priceCoins', 'svgLayerId') | Out-Null
        $id = Get-Prop $item 'id'
        $slot = Get-Prop $item 'slot'
        $nameVi = Get-Prop $item 'nameVi'
        $price = Get-Prop $item 'priceCoins'
        $layer = Get-Prop $item 'svgLayerId'

        Assert-True (($id -is [string]) -and ($id -cmatch '^[a-z0-9_-]+$')) "$ctx id '$id' must match ^[a-z0-9_-]+$."
        Assert-True ($cosmeticIds.Add([string]$id)) "$ctx duplicate cosmetic id '$id'."
        Assert-True ($Slots -ccontains $slot) "$ctx slot '$slot' must be hat|outfit|accessory."
        Assert-True (Is-NonEmptyString $nameVi) "$ctx nameVi must be non-empty."
        Assert-True ((Is-IntValue $price) -and ($price -ge 0)) "$ctx priceCoins must be integer >= 0."
        Assert-True ($layer -ceq $id) "$ctx svgLayerId ('$layer') MUST equal id ('$id')."

        if ($starterFree -ccontains $id) {
            Assert-True ($price -eq 0) "$ctx starter item '$id' must have priceCoins === 0."
        }
        $idx++
    }
    foreach ($sid in $starterFree) {
        Assert-True ($cosmeticIds.Contains($sid)) "cosmetics.json must include starter item '$sid'."
    }
}

# 4. Validate all available city packs in manifest.json
$availableCityMetas = @()
if ($null -ne $manifest) {
    $availableCityMetas = @((Get-Prop $manifest 'cities') | Where-Object { [bool](Get-Prop $_ 'available') -eq $true })
}
Assert-True ($availableCityMetas.Count -ge 1) "At least 1 city must be available in manifest.json."

$globalStageIds = New-Object System.Collections.Generic.HashSet[string]
$globalQuestionIds = New-Object System.Collections.Generic.HashSet[string]
$globalVocabIds = New-Object System.Collections.Generic.HashSet[string]

foreach ($cityMeta in $availableCityMetas) {
    $expectedCityId = [string](Get-Prop $cityMeta 'cityId')
    $expectedLevel = [string](Get-Prop $cityMeta 'level')
    $relDataPath = [string](Get-Prop $cityMeta 'dataPath')
    $cityFileName = [System.IO.Path]::GetFileName($relDataPath)
    $cityFullPath = Join-Path $RootDir ($relDataPath.TrimStart('.', '/', '\') -replace '/', '\')
    $sg = Read-JsonFile $cityFullPath
    if ($null -eq $sg) { continue }

    Assert-ObjectShape -Obj $sg -Context $cityFileName `
        -Required @('schemaVersion', 'cityId', 'nameEn', 'nameVi', 'countryEn', 'level', 'defaultTtsLang', 'stampId', 'stages', 'vocabBank') `
        -Allowed @('schemaVersion', 'cityId', 'order', 'nameEn', 'nameVi', 'countryEn', 'level', 'accentColor', 'defaultTtsLang', 'stampId', 'unlockRequirement', 'stages', 'vocabBank') | Out-Null

    Assert-True ((Get-Prop $sg 'schemaVersion') -ceq '1.0.0') "$cityFileName schemaVersion must be '1.0.0'."
    Assert-True ((Get-Prop $sg 'cityId') -ceq $expectedCityId) "$cityFileName cityId must be '$expectedCityId'."
    Assert-True ((Get-Prop $sg 'level') -ceq $expectedLevel) "$cityFileName level must be '$expectedLevel'."
    Assert-True ($LocaleCodes -ccontains (Get-Prop $sg 'defaultTtsLang')) "$cityFileName defaultTtsLang invalid."
    if (Has-Prop $sg 'accentColor') {
        Assert-True ((Get-Prop $sg 'accentColor') -cmatch '^#[0-9A-Fa-f]{6}$') "$cityFileName accentColor must be #RRGGBB."
    }

    # Validate vocabBank
    $vocabBank = @(Get-Prop $sg 'vocabBank')
    Assert-True ($vocabBank.Count -ge 20) "$cityFileName vocabBank should have rich vocab (>=20, found $($vocabBank.Count))."
    $vocabIds = New-Object System.Collections.Generic.HashSet[string]
    $vIdx = 0
    foreach ($v in $vocabBank) {
        $vCtx = "$cityFileName vocabBank[$vIdx]"
        Assert-ObjectShape -Obj $v -Context $vCtx `
            -Required @('id', 'term', 'meaningVi', 'exampleEn', 'exampleVi', 'level', 'cityId') `
            -Allowed @('id', 'term', 'ipa', 'partOfSpeech', 'meaningVi', 'exampleEn', 'exampleVi', 'level', 'cityId', 'tags') | Out-Null
        $vid = Get-Prop $v 'id'
        Assert-True (($vid -is [string]) -and ($vid -cmatch '^[a-z0-9_-]+$')) "$vCtx id '$vid' invalid."
        Assert-True ($vocabIds.Add([string]$vid)) "$vCtx duplicate vocab id '$vid'."
        Assert-True ($globalVocabIds.Add([string]$vid)) "$vCtx global duplicate vocab id '$vid'."
        Assert-True (Is-NonEmptyString (Get-Prop $v 'term')) "$vCtx term empty."
        Assert-True (Is-NonEmptyString (Get-Prop $v 'meaningVi')) "$vCtx meaningVi empty."
        Assert-True (Is-NonEmptyString (Get-Prop $v 'exampleEn')) "$vCtx exampleEn empty."
        Assert-True (Is-NonEmptyString (Get-Prop $v 'exampleVi')) "$vCtx exampleVi empty."
        Assert-True ($CefrLevels -ccontains (Get-Prop $v 'level')) "$vCtx level invalid."
        Assert-True ((Get-Prop $v 'cityId') -ceq $expectedCityId) "$vCtx cityId must be '$expectedCityId'."
        if (Has-Prop $v 'partOfSpeech') {
            Assert-True ($PartsOfSpeech -ccontains (Get-Prop $v 'partOfSpeech')) "$vCtx partOfSpeech invalid."
        }
        $vIdx++
    }

    # Validate stages and questions
    $stages = @(Get-Prop $sg 'stages')
    Assert-True ($stages.Count -eq 4) "$cityFileName must have 4 stages (found $($stages.Count))."

    $stageIds = New-Object System.Collections.Generic.HashSet[string]
    $questionIds = New-Object System.Collections.Generic.HashSet[string]
    $seenTypes = New-Object System.Collections.Generic.HashSet[string]
    $totalQuestions = 0

    $sIdx = 0
    foreach ($st in $stages) {
        $sCtx = "$cityFileName stages[$sIdx]"
        Assert-ObjectShape -Obj $st -Context $sCtx `
            -Required @('id', 'order', 'titleVi', 'titleEn', 'sceneTheme', 'level', 'questions') `
            -Allowed @('id', 'order', 'titleVi', 'titleEn', 'descriptionVi', 'sceneTheme', 'level', 'isBossStage', 'rewardCoins', 'questions') | Out-Null

        $sid = Get-Prop $st 'id'
        Assert-True (($sid -is [string]) -and ($sid -cmatch '^[a-z0-9_-]+$')) "$sCtx id invalid."
        Assert-True ($stageIds.Add([string]$sid)) "$sCtx duplicate stage id '$sid'."
        Assert-True ($globalStageIds.Add([string]$sid)) "$sCtx global duplicate stage id '$sid'."
        Assert-True ($SceneThemes -ccontains (Get-Prop $st 'sceneTheme')) "$sCtx sceneTheme invalid."
        Assert-True ($CefrLevels -ccontains (Get-Prop $st 'level')) "$sCtx level invalid."
        if (Has-Prop $st 'rewardCoins') {
            $rc = Get-Prop $st 'rewardCoins'
            Assert-True ((Is-IntValue $rc) -and ($rc -ge 20)) "$sCtx rewardCoins must be integer >= 20."
        }

        $questions = @(Get-Prop $st 'questions')
        Assert-True ($questions.Count -ge 4 -and $questions.Count -le 12) "$sCtx questions count ($($questions.Count)) must be in [4..12]."
        if ($questions.Count -ne 7) {
            Add-Warn "$sCtx has $($questions.Count) questions (SPEC.md blueprint specifies 7 questions per stage)."
        }

        $qIdx = 0
        foreach ($q in $questions) {
            $totalQuestions++
            $qCtx = "$sCtx.questions[$qIdx]"
            $qBaseAllowed = @('id', 'type', 'level', 'skill', 'context', 'promptEn', 'promptVi', 'hintVi', 'explanationVi', 'culturalTipVi', 'ttsText', 'ttsLang', 'vocabIds', 'rewardCoins')
            foreach ($reqQ in @('id', 'type', 'level', 'promptEn', 'promptVi', 'explanationVi', 'vocabIds')) {
                Assert-True (Has-Prop $q $reqQ) "$qCtx missing required property '$reqQ'."
            }

            $qid = Get-Prop $q 'id'
            $qtype = Get-Prop $q 'type'
            Assert-True (($qid -is [string]) -and ($qid -cmatch '^[a-z0-9_-]+$')) "$qCtx id '$qid' invalid."
            Assert-True ($questionIds.Add([string]$qid)) "$qCtx duplicate question id '$qid'."
            Assert-True ($globalQuestionIds.Add([string]$qid)) "$qCtx global duplicate question id '$qid'."
            Assert-True ($CefrLevels -ccontains (Get-Prop $q 'level')) "$qCtx level invalid."
            Assert-True (Is-NonEmptyString (Get-Prop $q 'promptEn')) "$qCtx promptEn empty."
            Assert-True (Is-NonEmptyString (Get-Prop $q 'promptVi')) "$qCtx promptVi empty."

            $expl = Get-Prop $q 'explanationVi'
            Assert-True (($expl -is [string]) -and ($expl.Length -ge 10)) "$qCtx explanationVi must have length >= 10."

            if (Has-Prop $q 'skill') {
                Assert-True ($Skills -ccontains (Get-Prop $q 'skill')) "$qCtx skill invalid."
            }
            if (Has-Prop $q 'ttsLang') {
                Assert-True ($LocaleCodes -ccontains (Get-Prop $q 'ttsLang')) "$qCtx ttsLang invalid."
            }
            if (Has-Prop $q 'rewardCoins') {
                $qrc = Get-Prop $q 'rewardCoins'
                Assert-True ((Is-IntValue $qrc) -and ($qrc -ge 5) -and ($qrc -le 50)) "$qCtx rewardCoins must be in [5..50]."
            }
            if (Has-Prop $q 'context') {
                $ctxObj = Get-Prop $q 'context'
                Assert-ObjectShape -Obj $ctxObj -Context "$qCtx.context" `
                    -Required @('npcName', 'npcRole', 'location', 'lineEn', 'lineVi') `
                    -Allowed @('npcName', 'npcRole', 'npcAvatar', 'location', 'lineEn', 'lineVi', 'ttsLang') | Out-Null
                if (Has-Prop $ctxObj 'ttsLang') {
                    Assert-True ($LocaleCodes -ccontains (Get-Prop $ctxObj 'ttsLang')) "$qCtx.context.ttsLang invalid."
                }
            }

            $qVids = @(Get-Prop $q 'vocabIds')
            Assert-True ($qVids.Count -ge 1) "$qCtx vocabIds must have at least 1 item."
            foreach ($vid in $qVids) {
                Assert-True ($vocabIds.Contains([string]$vid)) "$qCtx orphan vocabId '$vid' not found in vocabBank."
            }

            [void]$seenTypes.Add([string]$qtype)
            $typeAllowed = @()

            switch ($qtype) {
                'mcq' {
                    $typeAllowed = @('options', 'correctIndex')
                    $opts = @(Get-Prop $q 'options')
                    Assert-True ($opts.Count -eq 4) "$qCtx mcq options must have 4 items."
                    for ($oi = 0; $oi -lt $opts.Count; $oi++) {
                        Assert-ObjectShape -Obj $opts[$oi] -Context "$qCtx.options[$oi]" -Required @('textEn') -Allowed @('textEn', 'noteVi') | Out-Null
                        Assert-True (Is-NonEmptyString (Get-Prop $opts[$oi] 'textEn')) "$qCtx.options[$oi].textEn empty."
                    }
                    $ci = Get-Prop $q 'correctIndex'
                    Assert-True ((Is-IntValue $ci) -and ($ci -ge 0) -and ($ci -le 3)) "$qCtx correctIndex must be integer in [0..3]."
                }
                'cloze' {
                    $typeAllowed = @('sentenceWithBlank', 'acceptedAnswers', 'wordBankHint')
                    $swb = Get-Prop $q 'sentenceWithBlank'
                    Assert-True (($swb -is [string]) -and $swb.Contains('___')) "$qCtx cloze sentenceWithBlank must contain '___'."
                    $ans = @(Get-Prop $q 'acceptedAnswers')
                    Assert-True ($ans.Count -ge 1) "$qCtx cloze acceptedAnswers must have >= 1 item."
                    foreach ($a in $ans) {
                        Assert-True (Is-NonEmptyString $a) "$qCtx cloze acceptedAnswers contains empty entry."
                    }
                }
                'sentence_builder' {
                    $typeAllowed = @('tokens', 'acceptedSentences')
                    $toks = @(Get-Prop $q 'tokens')
                    Assert-True ($toks.Count -ge 3) "$qCtx sentence_builder tokens must have >= 3 items."
                    foreach ($t in $toks) {
                        Assert-True (Is-NonEmptyString $t) "$qCtx sentence_builder tokens contains empty entry."
                    }
                    $accS = @(Get-Prop $q 'acceptedSentences')
                    Assert-True ($accS.Count -ge 1) "$qCtx sentence_builder acceptedSentences must have >= 1 item."
                    foreach ($s in $accS) {
                        Assert-True (Is-NonEmptyString $s) "$qCtx sentence_builder acceptedSentences contains empty entry."
                    }
                }
                'error_id' {
                    $typeAllowed = @('segments', 'errorSegmentIndex', 'correctionEn')
                    $segs = @(Get-Prop $q 'segments')
                    Assert-True ($segs.Count -ge 3 -and $segs.Count -le 6) "$qCtx error_id segments count ($($segs.Count)) must be in [3..6]."
                    $ei = Get-Prop $q 'errorSegmentIndex'
                    Assert-True ((Is-IntValue $ei) -and ($ei -ge 0) -and ($ei -lt $segs.Count)) "$qCtx errorSegmentIndex ($ei) out of range [0..$($segs.Count - 1)]."
                    Assert-True (Is-NonEmptyString (Get-Prop $q 'correctionEn')) "$qCtx error_id correctionEn empty."
                }
                'listening' {
                    $typeAllowed = @('audioScriptEn', 'audioScriptVi', 'responseMode', 'options', 'correctIndex', 'sentenceWithBlank', 'acceptedAnswers')
                    Assert-True (Is-NonEmptyString (Get-Prop $q 'audioScriptEn')) "$qCtx listening audioScriptEn empty."
                    Assert-True (Is-NonEmptyString (Get-Prop $q 'audioScriptVi')) "$qCtx listening audioScriptVi empty."
                    $rm = Get-Prop $q 'responseMode'
                    Assert-True (@('mcq', 'cloze') -ccontains $rm) "$qCtx listening responseMode '$rm' must be 'mcq' or 'cloze'."
                    if ($rm -ceq 'mcq') {
                        $opts = @(Get-Prop $q 'options')
                        Assert-True ($opts.Count -eq 4) "$qCtx listening(mcq) must have 4 options."
                        for ($oi = 0; $oi -lt $opts.Count; $oi++) {
                            Assert-ObjectShape -Obj $opts[$oi] -Context "$qCtx.options[$oi]" -Required @('textEn') -Allowed @('textEn') | Out-Null
                            Assert-True (Is-NonEmptyString (Get-Prop $opts[$oi] 'textEn')) "$qCtx.options[$oi].textEn empty."
                        }
                        $ci = Get-Prop $q 'correctIndex'
                        Assert-True ((Is-IntValue $ci) -and ($ci -ge 0) -and ($ci -le 3)) "$qCtx listening(mcq) correctIndex must be in [0..3]."
                    } elseif ($rm -ceq 'cloze') {
                        $swb = Get-Prop $q 'sentenceWithBlank'
                        Assert-True (($swb -is [string]) -and $swb.Contains('___')) "$qCtx listening(cloze) sentenceWithBlank must contain '___'."
                        $ans = @(Get-Prop $q 'acceptedAnswers')
                        Assert-True ($ans.Count -ge 1) "$qCtx listening(cloze) acceptedAnswers must have >= 1 item."
                    }
                }
                'speaking' {
                    $typeAllowed = @('targetSpeechEn', 'acceptedTranscripts', 'expectedKeywords', 'minMatchScore', 'fallback')
                    Assert-True (Is-NonEmptyString (Get-Prop $q 'targetSpeechEn')) "$qCtx speaking targetSpeechEn empty."
                    $kws = @(Get-Prop $q 'expectedKeywords')
                    Assert-True ($kws.Count -ge 1) "$qCtx speaking expectedKeywords must have >= 1 item."
                    $mms = Get-Prop $q 'minMatchScore'
                    Assert-True ((Is-NumberValue $mms) -and ($mms -ge 0.5) -and ($mms -le 1.0)) "$qCtx speaking minMatchScore ($mms) must be in [0.5..1.0]."

                    $fb = Get-Prop $q 'fallback'
                    Assert-True ($null -ne $fb) "$qCtx speaking must include fallback."
                    if ($null -ne $fb) {
                        Assert-ObjectShape -Obj $fb -Context "$qCtx.fallback" `
                            -Required @('mode') `
                            -Allowed @('mode', 'options', 'correctIndex', 'sentenceWithBlank', 'acceptedAnswers') | Out-Null
                        $fm = Get-Prop $fb 'mode'
                        Assert-True (@('mcq', 'cloze') -ccontains $fm) "$qCtx.fallback.mode '$fm' must be 'mcq' or 'cloze'."
                        if ($fm -ceq 'mcq') {
                            $opts = @(Get-Prop $fb 'options')
                            Assert-True ($opts.Count -eq 4) "$qCtx.fallback(mcq) must have 4 options."
                            for ($oi = 0; $oi -lt $opts.Count; $oi++) {
                                Assert-ObjectShape -Obj $opts[$oi] -Context "$qCtx.fallback.options[$oi]" -Required @('textEn') -Allowed @('textEn') | Out-Null
                                Assert-True (Is-NonEmptyString (Get-Prop $opts[$oi] 'textEn')) "$qCtx.fallback.options[$oi].textEn empty."
                            }
                            $ci = Get-Prop $fb 'correctIndex'
                            Assert-True ((Is-IntValue $ci) -and ($ci -ge 0) -and ($ci -le 3)) "$qCtx.fallback(mcq) correctIndex must be in [0..3]."
                        } elseif ($fm -ceq 'cloze') {
                            $swb = Get-Prop $fb 'sentenceWithBlank'
                            Assert-True (($swb -is [string]) -and $swb.Contains('___')) "$qCtx.fallback(cloze) sentenceWithBlank must contain '___'."
                            $ans = @(Get-Prop $fb 'acceptedAnswers')
                            Assert-True ($ans.Count -ge 1) "$qCtx.fallback(cloze) acceptedAnswers must have >= 1 item."
                        }
                    }
                }
                default {
                    Add-Fail "$qCtx unknown question type '$qtype'."
                }
            }

            if ($typeAllowed.Count -gt 0) {
                $allQAllowed = $qBaseAllowed + $typeAllowed
                foreach ($qp in (Get-PropNames $q)) {
                    if (-not ($allQAllowed -ccontains $qp)) {
                        Add-Fail "$qCtx unexpected property '$qp' for type '$qtype'."
                    }
                }
            }
            $qIdx++
        }
        $sIdx++
    }

    foreach ($reqType in @('mcq', 'cloze', 'sentence_builder', 'error_id', 'listening', 'speaking')) {
        Assert-True ($seenTypes.Contains($reqType)) "$cityFileName must include question type '$reqType'."
    }
    Write-Host "$expectedCityId totals: $($stages.Count) stages, $totalQuestions questions, $($vocabBank.Count) vocab items." -ForegroundColor Gray
}

# 5. Static scan of index.html, css/*, js/*
$indexPath = Join-Path $RootDir 'index.html'
Assert-True (Test-Path -LiteralPath $indexPath) "Root index.html must exist."
if (Test-Path -LiteralPath $indexPath) {
    $indexHtml = Get-Content -LiteralPath $indexPath -Raw -Encoding UTF8
    Assert-True ($indexHtml -match '<script[^>]+type\s*=\s*["'']module["''][^>]+src\s*=\s*["'']\.\/js\/main\.js["'']') "index.html must load ./js/main.js with type='module'."
}

$codeFiles = @()
if (Test-Path -LiteralPath $indexPath) { $codeFiles += Get-Item -LiteralPath $indexPath }
foreach ($sub in @('css', 'js')) {
    $subDir = Join-Path $RootDir $sub
    Assert-True (Test-Path -LiteralPath $subDir) "Directory '$sub/' must exist."
    if (Test-Path -LiteralPath $subDir) {
        $codeFiles += Get-ChildItem -LiteralPath $subDir -Recurse -File -Include *.css, *.js, *.mjs
    }
}

$rootAbsPatterns = @(
    '(?:src|href|action)\s*=\s*["'']\/(?!\/)',
    'fetch\s*\(\s*["''`]\/(?!\/)',
    'url\s*\(\s*["'']?\/(?!\/)',
    '(?:import\s+[^;]*?from\s+|import\s*\()\s*["'']\/(?!\/)',
    '["''`]\/(?:css|js|data|assets|images)\/'
)

foreach ($f in $codeFiles) {
    $content = Get-Content -LiteralPath $f.FullName -Raw -Encoding UTF8
    $rel = $f.FullName.Substring($RootDir.Length).TrimStart('\', '/')
    foreach ($pat in $rootAbsPatterns) {
        if ($content -match $pat) {
            Add-Fail "Root-absolute path detected in $rel matching pattern: $pat"
        }
    }
    Add-Pass "Relative path scan: $rel"
}

# First-load asset size report
$firstLoadFiles = @()
$firstLoadFiles += $codeFiles
foreach ($df in @('data\manifest.json', 'data\cosmetics.json')) {
    $p = Join-Path $RootDir $df
    if (Test-Path -LiteralPath $p) { $firstLoadFiles += Get-Item -LiteralPath $p }
}
$totalBytes = ($firstLoadFiles | Measure-Object -Property Length -Sum).Sum
$totalKb = [math]::Round($totalBytes / 1024, 2)
Write-Host "First-load static bundle (HTML+CSS+JS+manifest+cosmetics): $totalKb KB" -ForegroundColor Gray
if ($totalKb -gt 150) {
    Add-Warn "First-load static size ($totalKb KB) exceeds 150 KB target in GAME_SPEC.md."
}

# Summary
Write-Host ""
Write-Host "Checks passed: $($script:PassedChecks)" -ForegroundColor Green
if ($script:Warnings.Count -gt 0) {
    Write-Host "Warnings ($($script:Warnings.Count)):" -ForegroundColor Yellow
    foreach ($w in $script:Warnings) { Write-Host "  [WARN] $w" -ForegroundColor Yellow }
}
if ($script:Failures.Count -gt 0) {
    Write-Host "Failures ($($script:Failures.Count)):" -ForegroundColor Red
    foreach ($fail in $script:Failures) { Write-Host "  [FAIL] $fail" -ForegroundColor Red }
    exit 1
}

Write-Host "ALL DATA & STATIC PATH CHECKS PASSED." -ForegroundColor Green
exit 0
