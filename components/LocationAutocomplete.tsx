
import React, { useState, useRef, useEffect } from 'react';
import { MapPin } from 'lucide-react';
import { ARGENTINE_LOCATIONS } from '../services/locations';

interface LocationAutocompleteProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
}

const LocationAutocomplete: React.FC<LocationAutocompleteProps> = ({ value, onChange, placeholder, className }) => {
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [filteredLocations, setFilteredLocations] = useState<string[]>([]);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Normalizer function to ignore accents and case (e.g. "Córdoba" -> "cordoba")
  const normalizeText = (text: string) => {
    return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  };

  const handleInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    onChange(val);

    if (val.length > 1) {
      const normalizedSearch = normalizeText(val);
      
      const filtered = ARGENTINE_LOCATIONS.filter(loc => 
        normalizeText(loc).includes(normalizedSearch)
      );
      
      // Limit to 50 results for performance and usability
      setFilteredLocations(filtered.slice(0, 50));
      setShowSuggestions(true);
    } else {
      setShowSuggestions(false);
    }
  };

  const handleSelect = (loc: string) => {
    onChange(loc);
    setShowSuggestions(false);
  };

  return (
    <div className="relative w-full" ref={wrapperRef}>
      <div className="relative">
        <MapPin className="absolute left-3 top-3 text-gray-400" size={16} />
        <input 
          type="text"
          className={`${className} pl-10`} // Ensure padding for icon
          value={value}
          onChange={handleInput}
          placeholder={placeholder || "Buscar localidad..."}
          onFocus={() => value.length > 1 && setShowSuggestions(true)}
          autoComplete="off"
        />
      </div>
      
      {showSuggestions && filteredLocations.length > 0 && (
        <ul className="absolute z-50 w-full bg-white border border-gray-200 rounded-lg shadow-2xl mt-1 max-h-60 overflow-y-auto custom-scrollbar animate-fadeIn">
          {filteredLocations.map((loc, idx) => (
            <li 
              key={idx}
              onClick={() => handleSelect(loc)}
              className="px-4 py-3 hover:bg-slate-50 cursor-pointer text-sm text-gray-800 border-b border-gray-50 last:border-0 flex items-center transition-colors font-medium"
            >
              <MapPin size={14} className="mr-2 text-blue-600 shrink-0" />
              <span className="truncate">{loc}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default LocationAutocomplete;
