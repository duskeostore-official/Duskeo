import { SIZES } from '../../../constants/site'
import type { Size } from '../../../types'

interface SizeSelectorProps {
  selected: Size | null
  isAvailable: (size: Size) => boolean
  onSelect: (size: Size) => void
}

export function SizeSelector({ selected, isAvailable, onSelect }: SizeSelectorProps) {
  return (
    <>
      <div className="product-size-heading">SELECT SIZE</div>
      <div className="product-size-options" role="group" aria-label="Select size">
        {SIZES.map((size) => {
          const available = isAvailable(size)
          const isSelected = size === selected
          const classes = ['product-size', isSelected && 'is-selected', !available && 'is-sold-out']
          return (
            <button
              key={size}
              type="button"
              className={classes.filter(Boolean).join(' ')}
              aria-pressed={isSelected}
              aria-label={`${size} — ${available ? 'in stock' : 'sold out'}`}
              onClick={() => onSelect(size)}
            >
              {size}
            </button>
          )
        })}
      </div>
    </>
  )
}
