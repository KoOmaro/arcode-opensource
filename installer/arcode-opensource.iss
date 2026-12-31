#define MyAppName "Arcode"
#define MyAppVersion "2027.2.28.6"
#define MyAppPublisher "Arcode Open Source"
#define MyAppExeName "arcode.exe"

[Setup]
AppId={{E3B6B7F1-5C2A-4D8B-9A41-7F0D2C6E9B13}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} Open Source {#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={localappdata}\Programs\{#MyAppName}
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir=..\release
OutputBaseFilename=arcode-opensource-setup
SetupIconFile=..\src\desktop\resources\icons\icon.ico
UninstallDisplayIcon={app}\{#MyAppExeName}
UninstallDisplayName={#MyAppName} Open Source
Compression=lzma2/normal
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
CloseApplications=yes
RestartApplications=no
DisableWelcomePage=no

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; GroupDescription: "Additional icons:"; Flags: unchecked

[Files]
Source: "..\app\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "Launch {#MyAppName}"; Flags: nowait postinstall skipifsilent

[InstallDelete]
; The egress bridge host used to keep a Chromium profile here; it now lives
; under %TEMP%, so remove the legacy folder on install/update.
Type: filesandordirs; Name: "{userappdata}\Arcode Bridge"

[UninstallDelete]
Type: filesandordirs; Name: "{app}"
Type: filesandordirs; Name: "{userappdata}\Arcode Bridge"
Type: filesandordirs; Name: "{userappdata}\ai.arcode.desktop.dev"

[Code]
procedure DeleteTree(const Dir: String);
var
  FindRec: TFindRec;
begin
  if FindFirst(Dir + '\*', FindRec) then
  begin
    try
      repeat
        if (FindRec.Name <> '.') and (FindRec.Name <> '..') then
        begin
          if (FindRec.Attributes and FILE_ATTRIBUTE_DIRECTORY) <> 0 then
          begin
            DeleteTree(Dir + '\' + FindRec.Name);
            RemoveDir(Dir + '\' + FindRec.Name);
          end
          else
            DeleteFile(Dir + '\' + FindRec.Name);
        end;
      until not FindNext(FindRec);
    finally
      FindClose(FindRec);
    end;
  end;
  RemoveDir(Dir);
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usPostUninstall then
  begin
    { Also remove the install directory itself (and leftovers), the legacy
      bridge profile, and the Electron userData directory so nothing is left
      behind in AppData. }
    DeleteTree(ExpandConstant('{app}'));
    DeleteTree(ExpandConstant('{userappdata}\Arcode Bridge'));
    DeleteTree(ExpandConstant('{userappdata}\ai.arcode.desktop.dev'));
  end;
end;
