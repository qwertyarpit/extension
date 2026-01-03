import * as vscode from 'vscode';
import * as path from 'path';

function getRelativeTime(mtime: number): string {
    const diff = Date.now() - mtime;
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
}

function isCodeFile(ext: string, size: number): boolean {
    const binaryExts = ['.png', '.jpg', '.jpeg', '.gif', '.ico', '.pdf', '.exe', '.dll', '.bin', '.zip', '.svg'];
    return !binaryExts.includes(ext.toLowerCase()) && size < 102400;
}

export async function getGraphData(rootUri: vscode.Uri) {
    const nodes: any[] = [];
    const edges: any[] = [];

    async function walk(uri: vscode.Uri, parentId: string | null, depth: number = 0): Promise<{ files: number, folders: number, langs: Record<string, number> }> {
        try {
            const stats = await vscode.workspace.fs.stat(uri);
            const name = path.basename(uri.fsPath);
            const id = uri.fsPath;
            const isDir = stats.type === vscode.FileType.Directory;

            const isHidden = depth > 1;

            let details = "";
            let myFiles = 0;
            let myFolders = 0;
            let myLangs: Record<string, number> = {};

            if (isDir) {
                const children = await vscode.workspace.fs.readDirectory(uri);

                const subFolders = children.filter(([name, type]) => type === vscode.FileType.Directory && !name.startsWith('.') && name !== 'node_modules');
                const subFiles = children.filter(([name, type]) => type === vscode.FileType.File && !name.startsWith('.'));

                // 1. Process Subfolders
                for (const [childName] of subFolders) {
                    const childUri = vscode.Uri.joinPath(uri, childName);
                    const childData = await walk(childUri, id, depth + 1);

                    myFiles += childData.files;
                    myFolders += childData.folders;
                    myFolders++;

                    for (const [ext, count] of Object.entries(childData.langs)) {
                        myLangs[ext] = (myLangs[ext] || 0) + count;
                    }
                }

                // 2. Process Files
                if (subFiles.length > 0) {
                    const hasSubFolders = subFolders.length > 0;

                    if (true) {
                        const clusterId = `${id}__cluster`;
                        nodes.push({
                            id: clusterId,
                            type: 'fileCluster',
                            data: { label: `+${subFiles.length} Files`, count: subFiles.length, parentId: id },
                            position: { x: 0, y: 0 },
                            hidden: isHidden
                        });

                        if (parentId || depth === 0) {
                            // CHANGED: 'smoothstep' -> 'step'
                            edges.push({ id: `e-${id}-${clusterId}`, source: id, target: clusterId, type: 'step', animated: true, hidden: isHidden });
                        }
                    }

                    for (const [fileName] of subFiles) {
                        const fileUri = vscode.Uri.joinPath(uri, fileName);
                        try {
                            const fExt = path.extname(fileName).toLowerCase();
                            const fStat = await vscode.workspace.fs.stat(fileUri);
                            const fMtime = getRelativeTime(fStat.mtime);
                            let fLoc = "File";

                            if (isCodeFile(fExt, fStat.size)) {
                                myLangs[fExt] = (myLangs[fExt] || 0) + 1;
                            }

                            myFiles++;
                            const fileId = fileUri.fsPath;

                            nodes.push({
                                id: fileId,
                                type: 'file',
                                data: { label: fileName, details: `${fLoc}, ${fMtime}` },
                                position: { x: 0, y: 0 },
                                hidden: true
                            });

                            // CHANGED: 'smoothstep' -> 'step'
                            edges.push({
                                id: `e-${id}-${fileId}`,
                                source: id,
                                target: fileId,
                                type: 'step',
                                animated: false,
                                hidden: true
                            });
                        } catch (e) { }
                    }
                }

                const countStr = `${myFolders} folders, ${myFiles} files`;
                const sortedLangs = Object.entries(myLangs).sort(([, a], [, b]) => b - a).slice(0, 2);
                const totalCode = Object.values(myLangs).reduce((a, b) => a + b, 0);
                let breakdownStr = totalCode > 0 ? sortedLangs.map(([ext, count]) => `${ext.replace('.', '').toUpperCase()} ${Math.round((count / totalCode) * 100)}%`).join(' ') : "Empty";

                nodes.push({
                    id: id,
                    type: 'folder',
                    data: { label: name, details: `${countStr}, ${breakdownStr}` },
                    position: { x: 0, y: 0 },
                    hidden: isHidden
                });

                if (parentId) {
                    // CHANGED: 'smoothstep' -> 'step'
                    edges.push({ id: `e-${parentId}-${id}`, source: parentId, target: id, type: 'step', animated: true, hidden: isHidden });
                }
            }
            return { files: myFiles, folders: myFolders, langs: myLangs };
        } catch (error) {
            console.error("Walk Error:", error);
            return { files: 0, folders: 0, langs: {} };
        }
    }

    await walk(rootUri, null, 0);
    return { nodes, edges };
}