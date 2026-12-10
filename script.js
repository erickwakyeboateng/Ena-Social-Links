const stage = document.querySelector(".gallery-stage");
const slides = Array.from(stage.children);
const controls = document.querySelector(".gallery-controls");
const count = document.querySelector(".gallery-count");
const currentPhoto = count.querySelector("span");
const playButton = document.querySelector(".gallery-play");
const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
let photoIndex = 0;
let inView = false;
let playback = "auto";
let slideshowTimer;

function movePhoto(direction) {
    slides[photoIndex].setAttribute("aria-hidden", "true");
    photoIndex = (photoIndex + direction + slides.length) % slides.length;
    slides[photoIndex].removeAttribute("aria-hidden");
    currentPhoto.textContent = String(photoIndex + 1);
}

function syncSlideshow() {
    const enabled = playback === "manual" || (playback === "auto" && !motionPreference.matches);
    const shouldPlay = enabled && inView && !document.hidden;

    if (shouldPlay && slideshowTimer === undefined) {
        slideshowTimer = window.setInterval(() => movePhoto(1), 4500);
    } else if (!shouldPlay && slideshowTimer !== undefined) {
        window.clearInterval(slideshowTimer);
        slideshowTimer = undefined;
    }

    playButton.textContent = shouldPlay || playback === "manual" ? "Pause slideshow" : "Play slideshow";
    count.setAttribute("aria-live", shouldPlay ? "off" : "polite");
}

function pauseSlideshow() {
    playback = "paused";
    syncSlideshow();
}

playButton.addEventListener("click", () => {
    playback = slideshowTimer !== undefined || playback === "manual" ? "paused" : "manual";
    syncSlideshow();
});

const visibleFraction = 0.5;
new IntersectionObserver(([entry]) => {
    inView = entry.intersectionRatio >= visibleFraction;
    syncSlideshow();
}, { threshold: visibleFraction }).observe(stage);

document.addEventListener("visibilitychange", syncSlideshow);
motionPreference.addEventListener("change", syncSlideshow);

function navigatePhoto(direction) {
    pauseSlideshow();
    movePhoto(direction);
}

document.querySelector(".gallery-prev").addEventListener("click", () => navigatePhoto(-1));
document.querySelector(".gallery-next").addEventListener("click", () => navigatePhoto(1));
stage.addEventListener("focus", pauseSlideshow);
controls.addEventListener("focusin", (event) => {
    if (event.target !== playButton) pauseSlideshow();
});
stage.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;

    event.preventDefault();
    navigatePhoto(event.key === "ArrowRight" ? 1 : -1);
});
controls.hidden = false;

async function refreshFacebookCards() {
    const list = document.querySelector(".facebook-posts");
    const response = await fetch(list.dataset.feedUrl, { cache: "no-cache" });
    if (!response.ok) return;

    const posts = await response.json();
    if (!Array.isArray(posts) || posts.length !== 3) return;

    const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" });
    const cards = Array.from(list.children);
    const updatedCards = posts.map((post, index) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(post.date) || typeof post.title !== "string" || !post.title.trim() || typeof post.summary !== "string") {
            throw new Error("Invalid Facebook card data.");
        }
        const link = new URL(post.url);
        if (link.protocol !== "https:" || !["facebook.com", "www.facebook.com", "web.facebook.com", "m.facebook.com"].includes(link.hostname)) {
            throw new Error("Invalid Facebook post link.");
        }

        const card = cards[index].cloneNode(true);
        const date = card.querySelector("time");
        const summary = card.querySelector("p");
        const readMore = card.querySelector("a");
        date.dateTime = post.date;
        date.textContent = dateFormat.format(new Date(post.date));
        card.querySelector("h3").textContent = post.title;
        summary.textContent = post.summary;
        summary.hidden = !post.summary;
        readMore.href = link.href;
        readMore.setAttribute("aria-label", `Read post on Facebook: ${post.title}`);
        return card;
    });

    if (!list.contains(document.activeElement)) list.replaceChildren(...updatedCards);
}

refreshFacebookCards().catch(() => {
    // The saved cards remain available if the feed cannot be loaded.
});
