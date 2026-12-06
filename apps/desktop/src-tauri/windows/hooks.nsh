; F6 (ADR 0032): register katabox-arch:// links for the current user (HKCU, as the installer is
; currentUser) and remove them on uninstall, only while they still point at this install.

!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr HKCU "Software\Classes\katabox-arch" "" "URL:KataBox Arch"
  WriteRegStr HKCU "Software\Classes\katabox-arch" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\katabox-arch\DefaultIcon" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\",0"
  WriteRegStr HKCU "Software\Classes\katabox-arch\shell\open\command" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    ReadRegStr $R7 HKCU "Software\Classes\katabox-arch\shell\open\command" ""
    ${If} $R7 == "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
      DeleteRegKey HKCU "Software\Classes\katabox-arch"
    ${EndIf}
  ${EndIf}
!macroend
