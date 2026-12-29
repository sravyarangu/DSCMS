import { useEffect, useId, useState } from 'react';

export default function SearchableSelect({ id, value, options, onChange, placeholder, disabled = false, required = false }) {
  const generatedId = useId();
  const listId = `${id || generatedId}-options`;
  const selected = options.find((option) => option.id === value);
  const [query, setQuery] = useState(selected?.label || '');

  useEffect(() => {
    setQuery(selected?.label || '');
  }, [selected?.id, selected?.label]);

  function handleChange(event) {
    const nextQuery = event.target.value;
    setQuery(nextQuery);
    const match = options.find((option) => option.label === nextQuery);
    onChange(match?.id || '');
  }

  return (
    <>
      <input
        id={id}
        type="search"
        list={listId}
        value={query}
        onChange={handleChange}
        placeholder={placeholder}
        autoComplete="off"
        disabled={disabled}
        required={required}
        aria-autocomplete="list"
      />
      <datalist id={listId}>
        {options.map((option) => <option key={option.id} value={option.label} />)}
      </datalist>
      {options.length === 0 && <small className="field-hint">No configured records are available.</small>}
    </>
  );
}
