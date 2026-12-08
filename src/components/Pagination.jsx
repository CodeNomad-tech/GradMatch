export default function Pagination({ pagination, onPage }) {
  if (!pagination || pagination.num_pages <= 1) return null;

  return (
    <nav aria-label="Pagination">
      <ul className="pagination justify-content-center mt-3">
        {pagination.has_previous && (
          <li className="page-item">
            <button type="button" className="page-link" onClick={() => onPage(pagination.page - 1)}>
              Previous
            </button>
          </li>
        )}
        <li className="page-item disabled">
          <span className="page-link">
            Page {pagination.page} of {pagination.num_pages}
          </span>
        </li>
        {pagination.has_next && (
          <li className="page-item">
            <button type="button" className="page-link" onClick={() => onPage(pagination.page + 1)}>
              Next
            </button>
          </li>
        )}
      </ul>
    </nav>
  );
}
