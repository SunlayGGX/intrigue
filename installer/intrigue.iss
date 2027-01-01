; Intrigue installer, compiled by scripts/package-win.mjs:  ISCC /DAppVersion=x.y.z installer\intrigue.iss
; Silent install: Intrigue-setup.exe /VERYSILENT /ALLUSERS|/CURRENTUSER [/ROLE=server|client] [/DATA="D:\Stories"] [/DIR=...] [/TASKS="desktopicon,firewall"]
#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif
#define AppName "Intrigue"
#define AppURL "https://github.com/SunlayGGX/intrigue"
#define AppExe "Intrigue.exe"

[Setup]
; AppId must never change: it is how a new version finds the old one.
AppId={{B4D2A6E1-93C7-4C58-9E0B-6F1A27D85C34}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher=SunlayGGX
AppPublisherURL={#AppURL}
AppSupportURL={#AppURL}/issues
AppUpdatesURL={#AppURL}/releases
AppComments=Plan the story of a game as a map, with your team
DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
DisableDirPage=no
LicenseFile=..\LICENSE
OutputDir=..\release
; No version in the name: releases/latest/download/Intrigue-setup.exe always gives the newest one.
OutputBaseFilename=Intrigue-setup
SetupIconFile=..\release\art\icon.ico
UninstallDisplayIcon={app}\{#AppExe}
UninstallDisplayName={#AppName}
VersionInfoVersion={#AppVersion}.0
VersionInfoProductName={#AppName}
VersionInfoDescription={#AppName} Setup
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
WizardImageFile=..\release\art\wizard.bmp
WizardSmallImageFile=..\release\art\wizard-small.bmp
; "Install for all users" or "only for me" is asked first. Updates keep the earlier answer.
PrivilegesRequired=admin
PrivilegesRequiredOverridesAllowed=dialog commandline
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
; Electron does not answer the Restart Manager; PrepareToInstall closes the app instead.
CloseApplications=no
RestartApplications=no
; %TEMP%\Setup Log *.txt tells what an update did.
SetupLogging=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "french"; MessagesFile: "compiler:Languages\French.isl"

[CustomMessages]
english.RoleTitle=Server or client
english.RoleSub=What is this computer for?
english.RoleText=One computer of the team keeps the stories. The others join it, and also work without it.
english.RoleServer=Server: this computer keeps the master copy, and shares it. You can write on it too.
english.RoleClient=Client: this computer joins a server, and works offline with its own copy.
english.DataTitle=Database folder
english.DataSub=Where should the server keep the stories, pictures and videos?
english.DataText=Pick a folder with room for the pictures and videos of the whole team. Uninstalling Intrigue never deletes it.
english.DataBad=Windows does not let programs write in this folder. Pick one outside of Program Files and Windows.
english.Firewall=Let teammates through the Windows firewall
english.FirewallGroup=Network:
english.StillOpen=Intrigue is still open. Close it, then try again.
english.RemoveCopy=Also delete the settings of Intrigue and the copy of the stories kept on this account?%n%nWork that never reached a server would be lost.
english.DataStays=The database of the server stays in:%n%n%1
french.RoleTitle=Serveur ou client
french.RoleSub=À quoi sert cet ordinateur ?
french.RoleText=Un ordinateur de l'équipe garde les histoires. Les autres s'y connectent, et travaillent aussi sans lui.
french.RoleServer=Serveur : cet ordinateur garde la copie de référence et la partage. On peut aussi y écrire.
french.RoleClient=Client : cet ordinateur se connecte à un serveur, et travaille hors ligne avec sa propre copie.
french.DataTitle=Dossier de la base de données
french.DataSub=Où le serveur doit-il garder les histoires, les images et les vidéos ?
french.DataText=Choisissez un dossier avec assez de place pour les images et vidéos de toute l'équipe. Désinstaller Intrigue ne le supprime jamais.
french.DataBad=Windows ne laisse pas les programmes écrire dans ce dossier. Choisissez-en un hors de Program Files et de Windows.
french.Firewall=Laisser passer l'équipe à travers le pare-feu de Windows
french.FirewallGroup=Réseau :
french.StillOpen=Intrigue est encore ouvert. Fermez-le, puis réessayez.
french.RemoveCopy=Supprimer aussi les réglages d'Intrigue et la copie des histoires gardée sur ce compte ?%n%nLe travail qui n'a jamais atteint un serveur serait perdu.
french.DataStays=La base de données du serveur reste dans :%n%n%1

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"
Name: "firewall"; Description: "{cm:Firewall}"; GroupDescription: "{cm:FirewallGroup}"; Check: IsServer and IsAdminInstallMode

[InstallDelete]
; Files of an earlier version that this one no longer has.
Type: filesandordirs; Name: "{app}\resources"
Type: filesandordirs; Name: "{app}\locales"

[Files]
Source: "..\release\Intrigue-win32-x64\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\LICENSE"; DestDir: "{app}"; DestName: "Intrigue-license.txt"; Flags: ignoreversion
Source: "..\public\licenses.txt"; DestDir: "{app}"; DestName: "Third-party-licenses.txt"; Flags: ignoreversion

[Dirs]
Name: "{code:DataDir}"; Check: IsServer; Flags: uninsneveruninstall

[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\{#AppExe}"; AppUserModelID: "app.intrigue.desktop"
Name: "{group}\{cm:UninstallProgram,{#AppName}}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExe}"; AppUserModelID: "app.intrigue.desktop"; Tasks: desktopicon

[Run]
; Windows saves a Block rule when its own "allow access" question is cancelled, and Block wins: clear the old rules first.
Filename: "{sys}\netsh.exe"; Parameters: "advfirewall firewall delete rule name=all dir=in program=""{app}\{#AppExe}"""; Flags: runhidden; Check: IsAdminInstallMode; Tasks: firewall
Filename: "{sys}\netsh.exe"; Parameters: "advfirewall firewall add rule name=""Intrigue server"" dir=in action=allow protocol=TCP program=""{app}\{#AppExe}"" enable=yes profile=any"; Flags: runhidden; Check: IsAdminInstallMode; Tasks: firewall
Filename: "{app}\{#AppExe}"; Description: "{cm:LaunchProgram,{#AppName}}"; Flags: nowait postinstall skipifsilent runasoriginaluser
; Started by the updater in the app: come back.
Filename: "{app}\{#AppExe}"; Parameters: "{code:How}"; Flags: nowait runasoriginaluser; Check: Relaunch

[UninstallRun]
Filename: "{sys}\netsh.exe"; Parameters: "advfirewall firewall delete rule name=all dir=in program=""{app}\{#AppExe}"""; Flags: runhidden; RunOnceId: "Firewall"; Check: IsAdminInstallMode

[UninstallDelete]
Type: files; Name: "{app}\setup.txt"

[Code]
var
  RolePage: TInputOptionWizardPage;
  DataPage: TInputDirWizardPage;
  Closed: Boolean;

function Switch(const Name: String): Boolean;
var
  I: Integer;
begin
  Result := False;
  for I := 1 to ParamCount do
    if CompareText(ParamStr(I), Name) = 0 then Result := True;
end;

function Relaunch: Boolean;
begin
  Result := Switch('/RELAUNCH');
end;

// A server whose window was closed comes back next to the clock.
function How(Param: String): String;
begin
  Result := '';
  if Switch('/HIDDEN') then Result := '--hidden';
end;

procedure InitializeWizard;
begin
  RolePage := CreateInputOptionPage(wpLicense, CustomMessage('RoleTitle'), CustomMessage('RoleSub'), CustomMessage('RoleText'), True, False);
  RolePage.Add(CustomMessage('RoleServer'));
  RolePage.Add(CustomMessage('RoleClient'));
  if CompareText(ExpandConstant('{param:ROLE|}') + '', '') <> 0 then
    RolePage.SelectedValueIndex := Ord(CompareText(ExpandConstant('{param:ROLE|}'), 'server') <> 0)
  else
    RolePage.SelectedValueIndex := Ord(GetPreviousData('Role', 'client') <> 'server');
  DataPage := CreateInputDirPage(wpSelectDir, CustomMessage('DataTitle'), CustomMessage('DataSub'), CustomMessage('DataText'), False, '{#AppName}');
  DataPage.Add('');
  DataPage.Values[0] := ExpandConstant('{param:DATA|}');
  if DataPage.Values[0] = '' then DataPage.Values[0] := GetPreviousData('Data', ExpandConstant('{autodocs}\{#AppName}'));
end;

function IsServer: Boolean;
begin
  Result := RolePage.SelectedValueIndex = 0;
end;

function DataDir(Param: String): String;
begin
  Result := RemoveBackslashUnlessRoot(DataPage.Values[0]);
end;

function ShouldSkipPage(PageID: Integer): Boolean;
begin
  Result := (PageID = DataPage.ID) and not IsServer;
end;

function Inside(const Dir, Parent: String): Boolean;
begin
  Result := Pos(Lowercase(AddBackslash(Parent)), Lowercase(AddBackslash(Dir))) = 1;
end;

function NextButtonClick(CurPageID: Integer): Boolean;
begin
  Result := True;
  if (CurPageID = DataPage.ID) and (Inside(DataDir(''), ExpandConstant('{commonpf64}')) or Inside(DataDir(''), ExpandConstant('{commonpf32}')) or Inside(DataDir(''), ExpandConstant('{win}')) or Inside(DataDir(''), WizardDirValue)) then begin
    MsgBox(CustomMessage('DataBad'), mbError, MB_OK);
    Result := False;
  end;
end;

procedure RegisterPreviousData(PreviousDataKey: Integer);
var
  Role: String;
begin
  if IsServer then Role := 'server' else Role := 'client';
  SetPreviousData(PreviousDataKey, 'Role', Role);
  SetPreviousData(PreviousDataKey, 'Data', DataDir(''));
end;

function UpdateReadyMemo(Space, NewLine, MemoUserInfoInfo, MemoDirInfo, MemoTypeInfo, MemoComponentsInfo, MemoGroupInfo, MemoTasksInfo: String): String;
begin
  if IsServer then
    Result := CustomMessage('RoleServer') + NewLine + NewLine + MemoDirInfo + NewLine + NewLine + CustomMessage('DataTitle') + ':' + NewLine + Space + DataDir('')
  else
    Result := CustomMessage('RoleClient') + NewLine + NewLine + MemoDirInfo;
  if MemoTasksInfo <> '' then Result := Result + NewLine + NewLine + MemoTasksInfo;
end;

// What the app reads at start (src/main/main.ts).
procedure CurStepChanged(CurStep: TSetupStep);
var
  Lines: TArrayOfString;
begin
  if CurStep <> ssPostInstall then Exit;
  SetArrayLength(Lines, 2);
  if IsServer then begin Lines[0] := 'role=server'; Lines[1] := 'data=' + DataDir(''); end
  else begin Lines[0] := 'role=client'; Lines[1] := 'data='; end;
  SaveStringsToUTF8File(ExpandConstant('{app}\setup.txt'), Lines, False);
end;

function Running: Boolean;
var
  Code: Integer;
begin
  Result := Exec(ExpandConstant('{cmd}'), '/C tasklist /FI "IMAGENAME eq {#AppExe}" /NH | find /I "{#AppExe}"', '', SW_HIDE, ewWaitUntilTerminated, Code) and (Code = 0);
end;

function Gone(Tries: Integer): Boolean;
var
  I: Integer;
begin
  Result := not Running;
  for I := 1 to Tries do begin
    if Result then Exit;
    Sleep(300);
    Result := not Running;
  end;
end;

// Asks the running copy to save and quit, even when it only sits next to the clock. Never kills it.
function AppClosed(const Exe: String; Original: Boolean): Boolean;
var
  Code: Integer;
begin
  Result := not Running;
  if Result then Exit;
  if FileExists(Exe) then begin
    if Original then ExecAsOriginalUser(Exe, '--quit', '', SW_HIDE, ewNoWait, Code) else Exec(Exe, '--quit', '', SW_HIDE, ewNoWait, Code);
    Result := Gone(50);
  end;
  if Result then Exit;
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/IM {#AppExe}', '', SW_HIDE, ewWaitUntilTerminated, Code);
  Result := Gone(30);
end;

// Can the files of the app be replaced? A program that has just quit, or a virus scanner, can hold them for a moment.
function Free(const Name: String): Boolean;
var
  I: Integer;
begin
  Result := not FileExists(Name);
  for I := 1 to 60 do begin
    if Result then Exit;
    try
      TFileStream.Create(Name, fmOpenReadWrite or fmShareExclusive).Free;
      Result := True;
    except
    end;
    if not Result then Sleep(500);
  end;
end;

// Everything that can stop an update is found here, while the old version is still whole.
function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  Result := '';
  Closed := Running;
  if not AppClosed(ExpandConstant('{app}\{#AppExe}'), True) or not Free(ExpandConstant('{app}\{#AppExe}')) or not Free(ExpandConstant('{app}\resources\app.asar')) then Result := CustomMessage('StillOpen');
end;

// An update always brings the app back: the new version, or the old one if it could not be installed. [Run] starts it, but Windows can refuse that or the app can quit at once, and nobody would be told.
procedure DeinitializeSetup;
var
  Exe: String;
  I, Code: Integer;
begin
  if not Relaunch or not Closed then Exit;
  Exe := ExpandConstant('{app}\{#AppExe}');
  for I := 1 to 3 do begin
    Sleep(2500);
    if Running then Exit;
    Log('Intrigue is not running: starting it through the desktop.');
    Exec(ExpandConstant('{win}\explorer.exe'), '"' + Exe + '"', '', SW_SHOWNORMAL, ewNoWait, Code);
    Sleep(5000);
  end;
end;

// The database of a server always stays. The copy of a client goes only if the user says so.
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  Lines: TArrayOfString;
  Copy: String;
begin
  if CurUninstallStep = usUninstall then begin
    if not AppClosed(ExpandConstant('{app}\{#AppExe}'), False) then begin
      if not UninstallSilent then MsgBox(CustomMessage('StillOpen'), mbError, MB_OK);
      Abort;
    end;
    if not UninstallSilent and LoadStringsFromFile(ExpandConstant('{app}\setup.txt'), Lines) and (GetArrayLength(Lines) > 1) and (Pos('role=server', Lines[0]) > 0) then
      MsgBox(FmtMessage(CustomMessage('DataStays'), [GetPreviousData('Data', '')]), mbInformation, MB_OK);
  end;
  Copy := ExpandConstant('{userappdata}\{#AppName}');
  if (CurUninstallStep = usPostUninstall) and not UninstallSilent and DirExists(Copy) then
    if MsgBox(CustomMessage('RemoveCopy'), mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES then
      DelTree(Copy, True, True, True);
end;
