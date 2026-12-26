; "Birlikte aç" listesine girer, kullanıcının varsayılan oynatıcısını değiştirmez.
!macro customInstall
  WriteRegStr SHCTX "Software\Classes\Applications\Serit.exe" "FriendlyAppName" "Serit"
  WriteRegStr SHCTX "Software\Classes\Applications\Serit.exe\shell\open\command" "" '"$INSTDIR\Serit.exe" "%1"'
  WriteRegStr SHCTX "Software\Classes\Applications\Serit.exe\SupportedTypes" ".mp4" ""
  WriteRegStr SHCTX "Software\Classes\Applications\Serit.exe\SupportedTypes" ".mkv" ""
  WriteRegStr SHCTX "Software\Classes\Applications\Serit.exe\SupportedTypes" ".webm" ""
  WriteRegStr SHCTX "Software\Classes\Applications\Serit.exe\SupportedTypes" ".m4v" ""
  WriteRegStr SHCTX "Software\Classes\Applications\Serit.exe\SupportedTypes" ".mov" ""
  WriteRegStr SHCTX "Software\Classes\Applications\Serit.exe\SupportedTypes" ".avi" ""
  WriteRegStr SHCTX "Software\Classes\Applications\Serit.exe\SupportedTypes" ".ogv" ""
  WriteRegStr SHCTX "Software\Classes\Applications\Serit.exe\SupportedTypes" ".ts" ""
  WriteRegStr SHCTX "Software\Classes\Applications\Serit.exe\SupportedTypes" ".m2ts" ""
  WriteRegStr SHCTX "Software\Classes\Applications\Serit.exe\SupportedTypes" ".wmv" ""
  WriteRegStr SHCTX "Software\Classes\Applications\Serit.exe\SupportedTypes" ".flv" ""
!macroend
!macro customUnInstall
  DeleteRegKey SHCTX "Software\Classes\Applications\Serit.exe"
!macroend
