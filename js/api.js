const SF = {
    async request(path, params = {}) {
        const map = {
            "/trending/movie/week": "trending",
            "/movie/popular": "popular",
            "/movie/top_rated": "top_rated",
            "/movie/upcoming": "upcoming",
            "/movie/now_playing": "now_playing",
            "/search/movie": "search"
        };
        const type = map[path];
        if (type) {
            const q = new URLSearchParams({ type, page: String(params.page || 1) });
            if (params.query) q.set("q", params.query);
            const response = await fetch(`/api/tmdb?${q.toString()}`);
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || `TMDB request failed (${response.status}).`);
            return data;
        }
        if (path.startsWith("/movie/")) {
            const id = path.split("/")[2];
            const response = await fetch(`/api/tmdb?type=details&id=${encodeURIComponent(id)}`);
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || `TMDB request failed (${response.status}).`);
            return data;
        }
        throw new Error("Unsupported catalog request.");
    },

    poster(movie) {
        const config = window.ULMFLIX_CONFIG;
        return movie?.poster_path
            ? config.TMDB_IMAGE_URL + movie.poster_path
            : "assets/images/placeholder-movie.svg";
    },

    backdrop(movie) {
        const config = window.ULMFLIX_CONFIG;
        return movie?.backdrop_path
            ? config.TMDB_BACKDROP_URL + movie.backdrop_path
            : this.poster(movie);
    },

    escape(value) {
        return String(value ?? "").replace(/[&<>"']/g, c => ({
            "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"
        }[c]));
    },

    trending(page=1) { return this.request("/trending/movie/week", {page}); },
    popular(page=1) { return this.request("/movie/popular", {page}); },
    topRated(page=1) { return this.request("/movie/top_rated", {page}); },
    upcoming(page=1) { return this.request("/movie/upcoming", {page}); },
    nowPlaying(page=1) { return this.request("/movie/now_playing", {page}); },
    search(query,page=1) { return this.request("/search/movie", {query,page,include_adult:false}); },
    details(movieId) { return this.request(`/movie/${movieId}`, {append_to_response:"videos,credits"}); },

    productionOnly() { return true; }

};
