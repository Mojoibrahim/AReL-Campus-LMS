const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;

const parsePagination = query => {
    const page = query.page === undefined ? 1 : Number(query.page);
    const limit = query.limit === undefined ? DEFAULT_PAGE_SIZE : Number(query.limit);
    if (
        !Number.isSafeInteger(page) || page < 1
        || !Number.isSafeInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE
    ) {
        return null;
    }

    return { page, limit, skip: (page - 1) * limit };
};

const getPaginationMetadata = (page, limit, total) => {
    const totalPages = Math.ceil(total / limit);
    return {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages
    };
};

module.exports = { parsePagination, getPaginationMetadata };
