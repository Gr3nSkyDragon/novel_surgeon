# Novel Surgeon's additions to the Windows installer. electron-builder reads
# this file (build/installer.nsh) by itself.

# The installer's progress window opens just as the app closes for an
# update, and Windows won't bring a newly opened window in front of the
# program it then hands the screen to. So the window is kept above every
# other one while it works, without taking the keyboard from anything.
# It closes on its own once the new version opens.
!macro keepProgressInView
  ${IfNot} ${Silent}
    # HWND_TOPMOST (-1), with SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE (0x13).
    System::Call "user32::SetWindowPos(p $HWNDPARENT, p -1, i 0, i 0, i 0, i 0, i 0x13)"
  ${EndIf}
!macroend

# Runs right after the progress window appears. Everything after the first
# line is electron-builder's own check, unchanged: it waits for the app to
# close before the new files go in. Defining this hook stops electron-builder
# loading what that check needs, so it is loaded here instead.
!include "getProcessInfo.nsh"
Var pid
!macro customCheckAppRunning
  !insertmacro keepProgressInView
  !insertmacro IS_POWERSHELL_AVAILABLE
  !insertmacro _CHECK_APP_RUNNING
!macroend
