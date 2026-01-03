import * as vscode from 'vscode';
import { getGraphData } from './fileUtils';

export function activate(context: vscode.ExtensionContext) {

    let disposable = vscode.commands.registerCommand('visual-file-system.openGraph', async () => {

        // 1. Create the Webview Panel
        const panel = vscode.window.createWebviewPanel(
            'fileSystemGraph',
            'File System Visualizer',
            vscode.ViewColumn.One,
            {
                enableScripts: true,
                // Restrict the webview to only load resources from the 'build' folder
                localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'webview-ui', 'build')]
            }
        );

        // 2. Load the HTML content
        panel.webview.html = getWebviewContent(panel.webview, context);

        // 3. Handle Messages from the Frontend
        panel.webview.onDidReceiveMessage(async message => {

            // --- DEBUG LOG ---
            // This prints every message to the "Debug Console" so you know if it arrived
            console.log('EXTENSION RECEIVED:', message);

            // 1. HANDSHAKE
            if (message.command === 'requestInitialData') {
                if (vscode.workspace.workspaceFolders) {
                    const rootUri = vscode.workspace.workspaceFolders[0].uri;
                    const graphData = await getGraphData(rootUri);
                    panel.webview.postMessage({ command: 'loadGraph', data: graphData });
                }
            }

            // 2. OPEN FILE
            if (message.command === 'openFile') {
                try {
                    const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(message.path));
                    await vscode.window.showTextDocument(doc, { preview: false });
                } catch (error) {
                    vscode.window.showErrorMessage(`Could not open file: ${error}`);
                }
            }

            // 3. RENAME (Updated Logic)
            if (message.command === 'rename') {
                try {
                    const oldUri = vscode.Uri.file(message.path);
                    // Automatically calculate the new path safely
                    const newUri = vscode.Uri.joinPath(oldUri, '..', message.newName);

                    await vscode.workspace.fs.rename(oldUri, newUri);
                    vscode.window.showInformationMessage(`Renamed to ${message.newName}`);

                    // Refresh Graph
                    if (vscode.workspace.workspaceFolders) {
                        const rootUri = vscode.workspace.workspaceFolders[0].uri;
                        const newData = await getGraphData(rootUri);
                        panel.webview.postMessage({ command: 'loadGraph', data: newData });
                    }
                } catch (error) {
                    vscode.window.showErrorMessage(`Failed to rename: ${error}`);
                }
            }

            // 4. CREATE FILE (Updated Logic)
            if (message.command === 'createFile') {
                try {
                    const parentUri = vscode.Uri.file(message.parentPath);
                    const newFileUri = vscode.Uri.joinPath(parentUri, message.fileName);

                    await vscode.workspace.fs.writeFile(newFileUri, new Uint8Array());

                    // Refresh Graph
                    if (vscode.workspace.workspaceFolders) {
                        const rootUri = vscode.workspace.workspaceFolders[0].uri;
                        const newData = await getGraphData(rootUri);
                        panel.webview.postMessage({ command: 'loadGraph', data: newData });
                    }
                } catch (e) {
                    vscode.window.showErrorMessage(`Create file failed: ${e}`);
                }
            }

            // 5. CREATE FOLDER (Updated Logic)
            if (message.command === 'createFolder') {
                try {
                    const parentUri = vscode.Uri.file(message.parentPath);
                    const newFolderUri = vscode.Uri.joinPath(parentUri, message.folderName);

                    await vscode.workspace.fs.createDirectory(newFolderUri);

                    // Refresh Graph
                    if (vscode.workspace.workspaceFolders) {
                        const rootUri = vscode.workspace.workspaceFolders[0].uri;
                        const newData = await getGraphData(rootUri);
                        panel.webview.postMessage({ command: 'loadGraph', data: newData });
                    }
                } catch (e) {
                    vscode.window.showErrorMessage(`Create folder failed: ${e}`);
                }
            }

            // 6. DELETE (Keep existing)
            if (message.command === 'triggerDelete') {
                const uri = vscode.Uri.file(message.path);
                const confirm = await vscode.window.showInformationMessage(`Delete item?`, 'Yes', 'No');
                if (confirm === 'Yes') {
                    await vscode.workspace.fs.delete(uri, { recursive: true });
                    if (vscode.workspace.workspaceFolders) {
                        const rootUri = vscode.workspace.workspaceFolders[0].uri;
                        const newData = await getGraphData(rootUri);
                        panel.webview.postMessage({ command: 'loadGraph', data: newData });
                    }
                }
            }
        });
    });

    context.subscriptions.push(disposable);
}

export function deactivate() { }

// --- HELPER FUNCTION: Generates the HTML string ---
function getWebviewContent(webview: vscode.Webview, context: vscode.ExtensionContext) {
    // Get path to the JS bundle built by Vite
    const scriptUri = webview.asWebviewUri(
        vscode.Uri.joinPath(context.extensionUri, 'webview-ui', 'build', 'assets', 'index.js')
    );

    // Get path to the CSS bundle built by Vite
    const styleUri = webview.asWebviewUri(
        vscode.Uri.joinPath(context.extensionUri, 'webview-ui', 'build', 'assets', 'index.css')
    );

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
          <meta charset="UTF-8" />
          <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src ${webview.cspSource} 'unsafe-inline';">
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <link rel="stylesheet" type="text/css" href="${styleUri}">
          <title>Visual File System</title>
      </head>
      <body>
          <div id="root"></div>
          <script type="module" src="${scriptUri}"></script>
      </body>
      </html>
    `;
}