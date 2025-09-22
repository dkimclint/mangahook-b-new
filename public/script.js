const fetchBtn = document.getElementById("fetch-chapters-btn");
const seriesList = document.getElementById("chapters-list");
const chapterImages = document.getElementById("chapter-images");
const imagesWrapper = document.getElementById("images-wrapper");
const backToTopBtn = document.getElementById("back-to-top");
const themeToggle = document.getElementById("theme-toggle");
const chaptersToggle = document.getElementById("chapters-list-toggle");
const progressEl = document.getElementById("reading-progress");
const prevBtn = document.getElementById("prev-btn");
const nextBtn = document.getElementById("next-btn");

let allChapters = [];
let currentIndex = null;
let chapterScale = 1;
const minScale = 0.5;
const maxScale = 3;
let startDist = 0;
let startScale = 1;

// ------------------- Theme Toggle -------------------
if (localStorage.getItem("theme") === "light") {
  document.body.classList.add("light");
  themeToggle.textContent = "☀️";
} else {
  themeToggle.textContent = "🌙";
}

themeToggle.addEventListener("click", () => {
  document.body.classList.toggle("light");
  if (document.body.classList.contains("light")) {
    localStorage.setItem("theme", "light");
    themeToggle.textContent = "☀️";
  } else {
    localStorage.setItem("theme", "dark");
    themeToggle.textContent = "🌙";
  }
});

// ------------------- Load Chapters -------------------
async function loadChapters() {
  seriesList.innerHTML = "Loading...";
  const res = await fetch("/chapters");
  allChapters = await res.json();

  if (!allChapters.length) {
    seriesList.innerHTML = "No chapters found.";
    return;
  }

  const seriesMap = {};
  allChapters.forEach(chap => {
    if (!seriesMap[chap.series]) seriesMap[chap.series] = [];
    seriesMap[chap.series].push(chap);
  });

  seriesList.innerHTML = "";

  Object.keys(seriesMap).forEach(seriesName => {
    const seriesDiv = document.createElement("div");
    seriesDiv.className = "series-panel";

    const seriesTitle = document.createElement("h3");
    seriesTitle.textContent = seriesName;
    seriesTitle.className = "series-title";

    const chaptersContainer = document.createElement("div");
    chaptersContainer.className = "chapters-container";
    chaptersContainer.style.display = "none";

    seriesTitle.addEventListener("click", () => {
      chaptersContainer.style.display = chaptersContainer.style.display === "none" ? "block" : "none";
    });

    seriesMap[seriesName].forEach(chap => {
      const chapDiv = document.createElement("div");
      chapDiv.className = "chapter";
      chapDiv.textContent = chap.title;
      chapDiv.addEventListener("click", () => {
        displayChapter(chap);

        // Auto-close chapter list on mobile
        if (window.innerWidth <= 768) chaptersList.classList.remove("active");
        chaptersContainer.style.display = "none";
      });

      chaptersContainer.appendChild(chapDiv);
    });

    seriesDiv.appendChild(seriesTitle);
    seriesDiv.appendChild(chaptersContainer);
    seriesList.appendChild(seriesDiv);
  });
}

// ------------------- Display Chapter -------------------
function displayChapter(chap) {
  imagesWrapper.innerHTML = ""; // clear previous content

  // Chapter title
  const titleEl = document.createElement("h2");
  titleEl.textContent = chap.title;
  imagesWrapper.appendChild(titleEl);

  if (!chap.images || chap.images.length === 0) {
    const p = document.createElement("p");
    p.textContent = "No images available for this chapter.";
    imagesWrapper.appendChild(p);
    return;
  }

  // Append images
  chap.images.forEach(url => {
    const img = document.createElement("img");
    img.dataset.src = url;
    img.loading = "lazy";
    img.alt = chap.title;
    imagesWrapper.appendChild(img);
  });

  // Lazy load observer
  const lazyImages = imagesWrapper.querySelectorAll("img[loading='lazy']");
  const observer = new IntersectionObserver((entries, obs) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const imgEl = entry.target;
        imgEl.src = imgEl.dataset.src;
        obs.unobserve(imgEl);
      }
    });
  }, { root: chapterImages, rootMargin: "0px 0px 200px 0px" });

  lazyImages.forEach(img => observer.observe(img));

  // Scroll-to-top
  chapterImages.scrollTo({ top: 0, behavior: "smooth" });

  // Reading progress
  currentIndex = allChapters.findIndex(c => c.title === chap.title);
  if (progressEl) {
    progressEl.textContent = `Chapter ${currentIndex + 1} of ${allChapters.length}`;
  }

  // Reset zoom
  chapterScale = 1;
  imagesWrapper.style.transform = `scale(${chapterScale})`;

  updateNavButtons();
}

// ------------------- Zoom -------------------
function getDistance(touches) {
  const [touch1, touch2] = touches;
  const dx = touch2.clientX - touch1.clientX;
  const dy = touch2.clientY - touch1.clientY;
  return Math.hypot(dx, dy);
}

// Mouse wheel zoom (Ctrl only)
imagesWrapper.onwheel = e => {
  if (e.ctrlKey) {
    e.preventDefault();
    chapterScale += e.deltaY < 0 ? 0.1 : -0.1;
    chapterScale = Math.min(Math.max(chapterScale, minScale), maxScale);
    imagesWrapper.style.transform = `scale(${chapterScale})`;
  }
};

// Touch pinch-to-zoom
imagesWrapper.addEventListener("touchstart", e => {
  if (e.touches.length === 2) {
    startDist = getDistance(e.touches);
    startScale = chapterScale;
  }
}, { passive: false });

imagesWrapper.addEventListener("touchmove", e => {
  if (e.touches.length === 2) {
    e.preventDefault();
    const currentDist = getDistance(e.touches);
    const scaleFactor = currentDist / startDist;
    chapterScale = Math.min(Math.max(startScale * scaleFactor, minScale), maxScale);
    imagesWrapper.style.transform = `scale(${chapterScale})`;
  }
}, { passive: false });

// ------------------- Navigation -------------------
function updateNavButtons() {
  if (currentIndex === null) {
    prevBtn.style.display = "none";
    nextBtn.style.display = "none";
    return;
  }

  prevBtn.style.display = "block";
  nextBtn.style.display = "block";

  prevBtn.disabled = currentIndex <= 0;
  nextBtn.disabled = currentIndex >= allChapters.length - 1;

  prevBtn.onclick = () => {
    if (currentIndex > 0) {
      currentIndex--;
      displayChapter(allChapters[currentIndex]);
    }
  };

  nextBtn.onclick = () => {
    if (currentIndex < allChapters.length - 1) {
      currentIndex++;
      displayChapter(allChapters[currentIndex]);
    }
  };
}

// ------------------- Manual Fetch -------------------
fetchBtn.addEventListener("click", async () => {
  fetchBtn.disabled = true;
  fetchBtn.textContent = "Fetching...";
  await fetch("/fetch");
  await loadChapters();
  fetchBtn.disabled = false;
  fetchBtn.textContent = "Fetch New Chapters";
});

// ------------------- Back to Top -------------------
chapterImages.addEventListener("scroll", () => {
  backToTopBtn.style.display = chapterImages.scrollTop > 300 ? "block" : "none";
});

backToTopBtn.addEventListener("click", () => {
  chapterImages.scrollTo({ top: 0, behavior: "smooth" });
});

// ------------------- Hamburger Toggle -------------------
chaptersToggle.addEventListener("click", () => {
  chaptersList.classList.toggle("active");
});

// ------------------- Initial Load -------------------
loadChapters();

let currentSeriesChapters = []; // Chapters ng kasalukuyang series

function displayChapter(chap) {
  imagesWrapper.innerHTML = "";

  const titleEl = document.createElement("h2");
  titleEl.textContent = chap.title;
  imagesWrapper.appendChild(titleEl);

  if (!chap.images || chap.images.length === 0) {
    const p = document.createElement("p");
    p.textContent = "No images available for this chapter.";
    imagesWrapper.appendChild(p);
    return;
  }

  chap.images.forEach(url => {
    const img = document.createElement("img");
    img.dataset.src = url;
    img.loading = "lazy";
    img.alt = chap.title;
    imagesWrapper.appendChild(img);
  });

  // Lazy load (same as before)
  const lazyImages = imagesWrapper.querySelectorAll("img[loading='lazy']");
  const observer = new IntersectionObserver((entries, obs) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.src = entry.target.dataset.src;
        obs.unobserve(entry.target);
      }
    });
  }, { root: chapterImages, rootMargin: "0px 0px 200px 0px" });
  lazyImages.forEach(img => observer.observe(img));

  // Scroll-to-top
  chapterImages.scrollTo({ top: 0, behavior: "smooth" });

  // ✅ Set current series chapters
  currentSeriesChapters = allChapters.filter(c => c.series === chap.series);
  currentIndex = currentSeriesChapters.findIndex(c => c.title === chap.title);

  // Update reading progress
  if (progressEl) {
    progressEl.textContent = `Chapter ${currentIndex + 1} of ${currentSeriesChapters.length}`;
  }

  // Reset zoom
  chapterScale = 1;
  imagesWrapper.style.transform = `scale(${chapterScale})`;

  updateNavButtons();
}

function updateNavButtons() {
  if (currentIndex === null) {
    prevBtn.style.display = "none";
    nextBtn.style.display = "none";
    return;
  }

  prevBtn.style.display = "block";
  nextBtn.style.display = "block";

  prevBtn.disabled = currentIndex <= 0;
  nextBtn.disabled = currentIndex >= currentSeriesChapters.length - 1;

  prevBtn.onclick = () => {
    if (currentIndex > 0) {
      currentIndex--;
      displayChapter(currentSeriesChapters[currentIndex]);
    }
  };

  nextBtn.onclick = () => {
    if (currentIndex < currentSeriesChapters.length - 1) {
      currentIndex++;
      displayChapter(currentSeriesChapters[currentIndex]);
    }
  };
}

