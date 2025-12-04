// src/components/RatingStars.jsx
import React, { useState } from "react";
import "../styles/Stars.css";

export default function RatingStars({ value = 0, onChange }) {
    const [hover, setHover] = useState(null);

    function handleClick(v) {
        if (onChange) onChange(v);
    }

    return (
        <div className="rating-stars">
            {[1, 2, 3, 4, 5].map((n) => {
                const filled = hover ? hover >= n : value >= n;

                return (
                    <span
                        key={n}
                        className={"star" + (filled ? " filled" : "")}
                        onMouseEnter={() => setHover(n)}
                        onMouseLeave={() => setHover(null)}
                        onClick={(e) => {
                            e.stopPropagation();
                            handleClick(n);
                        }}
                    >
                        ★
                    </span>
                );
            })}
        </div>
    );
}
