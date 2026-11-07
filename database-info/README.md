# Tour Manager Database Location

The Windows app stores its SQLite database outside the application folder. It is not stored inside `Tour Manager.exe`.

## Windows location

The database file is:

```text
%LOCALAPPDATA%\Tour Manager\data.db
```

On most Windows PCs, this resolves to:

```text
C:\Users\<your-Windows-user>\AppData\Local\Tour Manager\data.db
```

To open the folder, press **Windows key + R**, enter:

```text
%LOCALAPPDATA%\Tour Manager
```

and press **Enter**. The database file is named `data.db`.

## Backing up or moving data

1. Close Tour Manager first.
2. Copy `data.db` to a safe location for backup, or transfer it to another computer.
3. To replace a database, close the app and place the intended `data.db` in that folder.

Do not move or replace the database while the app is running.

## Sharing with a client

Sharing the app does not automatically share its database. Each Windows account or computer has its own local `data.db`, so changes do not sync live. Copying a database gives the client a separate copy of the data as it existed at the time of copying; it does not create a shared database.
