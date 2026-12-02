; 卸载后清理 .castweave 文件关联。
;
; Tauri 的 APP_UNASSOCIATE 会删除 ProgID，但会留下扩展名键的默认值，
; 结果是卸载后文件仍显示为「CastWeave Project」，双击却打不开。
; 只在默认值确实指向本应用时删除，避免影响其他接管该扩展名的程序。

!macro NSIS_HOOK_POSTUNINSTALL
  ReadRegStr $0 SHCTX "Software\Classes\.castweave" ""
  ${If} $0 == "CastWeave Project"
    DeleteRegKey SHCTX "Software\Classes\.castweave"
  ${EndIf}
!macroend
