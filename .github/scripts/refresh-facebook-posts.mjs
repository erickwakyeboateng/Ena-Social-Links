import { writeFile } from "node:fs/promises";

const token = process.env.FACEBOOK_PAGE_ACCESS_TOKEN?.trim();
const graphBase = "https://graph.facebook.com/v27.0/";
const facebookHosts = new Set(["www.facebook.com", "facebook.com", "web.facebook.com", "m.facebook.com"]);
const sentences = new Intl.Segmenter("en", { granularity: "sentence" });

async function readGraph(path, query) {
    const url = new URL(path, graphBase);
    url.search = new URLSearchParams(query);
    const response = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        redirect: "error",
        signal: AbortSignal.timeout(15_000)
    });
    if (!response.ok) throw new Error(`Meta returned HTTP ${response.status} for ${path}.`);
    return response.json();
}

function excerpt(text, limit) {
    const characters = Array.from(text);
    if (characters.length <= limit) return text;
    const start = characters.slice(0, limit - 1).join("");
    return `${start.replace(/\s+\S*$/, "")}…`;
}

function createCard(post) {
    const message = (post.message ?? "").replace(/\s+/g, " ").trim();
    const firstSentence = sentences.segment(message)[Symbol.iterator]().next().value?.segment.trim() ?? "";
    const useSentence = firstSentence.length > 0 && firstSentence.length <= 110;

    return {
        date: new Date(post.created_time).toISOString().slice(0, 10),
        title: useSentence ? firstSentence : "News from ENA Ghana",
        summary: excerpt(useSentence ? message.slice(firstSentence.length).trim() : message, 260),
        url: new URL(post.permalink_url).href
    };
}

function isPublicPost(post) {
    const audience = post.privacy?.value;
    if (post.is_hidden || (audience && audience !== "EVERYONE") || !Number.isFinite(Date.parse(post.created_time))) return false;

    try {
        const link = new URL(post.permalink_url);
        return link.protocol === "https:" && facebookHosts.has(link.hostname);
    } catch {
        return false;
    }
}

async function refresh() {
    if (!token) {
        console.log("Facebook refresh skipped. Set the FACEBOOK_PAGE_ACCESS_TOKEN repository secret to enable it.");
        return;
    }

    const page = await readGraph("me", { fields: "id,username" });
    if (!/^\d+$/.test(page.id) || page.username?.toLowerCase() !== "engagenowafricaghana") {
        throw new Error("Use a Page access token for Engage Now Africa Ghana.");
    }

    const { data } = await readGraph(`${page.id}/published_posts`, {
        fields: "message,created_time,permalink_url,is_hidden,privacy",
        limit: "25"
    });
    const posts = data.filter(isPublicPost);
    posts.sort((first, second) => Date.parse(second.created_time) - Date.parse(first.created_time));
    if (posts.length < 3) throw new Error("Meta returned fewer than three public posts. The saved cards were kept.");

    const cards = posts.slice(0, 3).map(createCard);
    await writeFile(new URL("../../facebook-posts.json", import.meta.url), `${JSON.stringify(cards, null, 2)}\n`);
}

await refresh();
