function openHostedApp() {
    if (location.protocol !== 'file:') return;
    window.SMARTTAG_FILE_MODE = true;
    try {
        const url = new URL(window.SMARTTAG_APP_URL);
        if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Invalid public application URL.');
        location.replace(new URL('index.html', `${url.origin}/`).href);
    } catch {
        const main = document.createElement('main');
        main.className = 'portable-message';
        const title = document.createElement('h1');
        title.textContent = 'Connect this copy to your hosted SmartTag app';
        const message = document.createElement('p');
        message.textContent = 'The hosted URL has not been configured in app-config.js. Deploy the Vercel frontend and Render backend, then run npm run configure-hosting with both public HTTPS URLs before copying this folder.';
        const note = document.createElement('p');
        note.textContent = 'Database credentials stay on the server. No local MongoDB connection or Node.js installation is needed on computers opening this shortcut.';
        main.append(title, message, note);
        document.body.replaceChildren(main);
    }
}

openHostedApp();
