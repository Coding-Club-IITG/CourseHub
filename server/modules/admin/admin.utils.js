import { getAccessToken, getRequest, visitCourseById } from "../onedrive/onedrive.controller.js";
import axios from "axios";

export async function moveAllFolderFiles(fromFolderId, toFolderId) {
    const accessToken = await getAccessToken();
    var headers = {
        Authorization: `Bearer ${accessToken}`,
        Host: "graph.microsoft.com",
    };
    var url = `https://graph.microsoft.com/v1.0/me/drive/items/${fromFolderId}/children`;
    var config = {
        method: "get",
        url: url,
        headers: headers,
    };
    const response = await axios.get(config.url, {
        headers: config.headers,
    });
    response.data.value.map(async (file) => {
        await moveFile(file.id, toFolderId, file.name);
    });
}

async function moveFile(fileId, folderId, name) {
    const accessToken = await getAccessToken();
    var headers = {
        Authorization: `Bearer ${accessToken}`,
        Host: "graph.microsoft.com",
    };
    var url = `https://graph.microsoft.com/v1.0/me/drive/items/${fileId}`;
    var config = {
        method: "patch",
        url: url,
        headers: headers,
        data: {
            parentReference: {
                id: folderId,
            },
            name: name,
        },
    };
    const response = await axios.patch(config.url, config.data, {
        headers: config.headers,
    });

    return response?.data;
}
export async function getFolderVisitLink(folderName) {
    var access_token = await getAccessToken();
    var headers = {
        Authorization: `Bearer ${access_token}`,
        Host: "graph.microsoft.com",
    };
    var url = `https://graph.microsoft.com/v1.0/me/drive/root:/CourseHub Contributions/${folderName}:/`;
    var data = await getRequest(url, headers);
    return data["webUrl"];
}
export async function getFolderIdByName(folderName) {
    var access_token = await getAccessToken();
    var headers = {
        Authorization: `Bearer ${access_token}`,
        Host: "graph.microsoft.com",
    };
    var url = `https://graph.microsoft.com/v1.0/me/drive/root:/CourseHub Contributions/${folderName}:/`;
    var data = await getRequest(url, headers);
    return data["id"];
}

async function createFolder(folderName, parentFolderId) {
    var access_token = await getAccessToken();
    var headers = {
        Authorization: `Bearer ${access_token}`,
        Host: "graph.microsoft.com",
    };
    var url = `https://graph.microsoft.com/v1.0/me/drive/items/${parentFolderId}/children`;
    let data = {
        name: folderName,
        folder: {},
        "@microsoft.graph.conflictBehavior": "rename",
    };
    const resp = await axios.post(url, data, { headers });
    return resp?.data;
}

export async function createCourseStructure(foldername) {
    const rootCoursesFolder = "01OXYV37Y64PLOWXJRRBGKGSMVOFLO3OPZ";
    const resp = await createFolder(foldername, rootCoursesFolder);
    const newFolderId = resp?.id;
    if (!newFolderId) return;
    const yearResp = await createFolder("All Years", newFolderId);
    const newYearFolderId = yearResp?.id;
    if (!newYearFolderId) return;
    await createFolder("Exams", newYearFolderId);
    await createFolder("Notes", newYearFolderId);
    await createFolder("Books", newYearFolderId);
    await createFolder("Slides", newYearFolderId);
    await visitCourseById(newFolderId);
    return newFolderId;
}
