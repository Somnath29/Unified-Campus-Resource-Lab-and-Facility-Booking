'use client';

import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';
import { ResourceDTO } from '@lpu/shared';

interface ResourceComboboxProps {
  id?: string;
  resources: ResourceDTO[];
  value: string;
  onChange: (resourceId: string) => void;
  ariaLabel?: string;
}

interface DropdownPosition {
  placement: 'bottom' | 'top';
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

export function ResourceCombobox({
  id = 'booking-resource-select',
  resources,
  value,
  onChange,
  ariaLabel = 'Select Facility or Room',
}: ResourceComboboxProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [position, setPosition] = useState<DropdownPosition | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxRef = useRef<HTMLUListElement>(null);

  const selectedResource = resources.find((r) => r.id === value) || resources[0];

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const padding = 12;
    const spaceBelow = window.innerHeight - rect.bottom - padding;
    const spaceAbove = rect.top - padding;

    // Open downward whenever sufficient space exists (or more space below than above)
    const openDownward = spaceBelow >= 180 || spaceBelow >= spaceAbove;
    const available = openDownward ? spaceBelow : spaceAbove;
    const maxHeight = Math.min(260, Math.max(120, available));

    if (openDownward) {
      setPosition({
        placement: 'bottom',
        top: rect.bottom + 6,
        left: rect.left,
        width: rect.width,
        maxHeight,
      });
    } else {
      setPosition({
        placement: 'top',
        bottom: window.innerHeight - rect.top + 6,
        left: rect.left,
        width: rect.width,
        maxHeight,
      });
    }
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) {
      setPosition(null);
      return;
    }
    updatePosition();

    const idx = resources.findIndex((r) => r.id === value);
    setActiveIndex(idx >= 0 ? idx : 0);

    const handleScrollOrResize = () => updatePosition();
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        listboxRef.current &&
        !listboxRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, resources, value, updatePosition]);

  useEffect(() => {
    if (!isOpen || !listboxRef.current) return;
    const activeEl = listboxRef.current.querySelector<HTMLElement>(
      `[data-option-index="${activeIndex}"]`
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [isOpen, activeIndex]);

  const selectResource = (resource: ResourceDTO) => {
    onChange(resource.id);
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setActiveIndex((prev) => (prev < resources.length - 1 ? prev + 1 : 0));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setActiveIndex((prev) => (prev > 0 ? prev - 1 : resources.length - 1));
        break;
      case 'Home':
        e.preventDefault();
        setActiveIndex(0);
        break;
      case 'End':
        e.preventDefault();
        setActiveIndex(Math.max(0, resources.length - 1));
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (resources[activeIndex]) {
          selectResource(resources[activeIndex]);
        }
        break;
      case 'Escape':
        e.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
        break;
      case 'Tab':
        setIsOpen(false);
        break;
    }
  };

  const listboxId = `${id}-listbox`;
  const activeOptionId = resources[activeIndex] ? `${id}-option-${resources[activeIndex].id}` : undefined;

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-activedescendant={isOpen ? activeOptionId : undefined}
        onClick={() => setIsOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-sm text-left flex items-center justify-between gap-2 focus:outline-none focus:ring-2 focus:ring-[#F58220]/20 focus:border-[#F58220] transition"
      >
        <span className="truncate text-gray-900">
          {selectedResource
            ? `${selectedResource.name} (${selectedResource.category} • Capacity: ${selectedResource.capacity} • ${selectedResource.building})`
            : 'Select a facility or room...'}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-gray-400 shrink-0 transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen &&
        position &&
        typeof document !== 'undefined' &&
        createPortal(
          <ul
            ref={listboxRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            data-placement={position.placement}
            style={{
              position: 'fixed',
              top: position.top,
              bottom: position.bottom,
              left: position.left,
              width: position.width,
              maxHeight: position.maxHeight,
            }}
            className="z-[70] bg-white border border-gray-200 rounded-xl shadow-2xl py-1 overflow-y-auto focus:outline-none"
          >
            {resources.map((r, index) => {
              const isSelected = r.id === value;
              const isActive = index === activeIndex;
              return (
                <li
                  key={r.id}
                  id={`${id}-option-${r.id}`}
                  role="option"
                  aria-selected={isSelected}
                  data-option-index={index}
                  onMouseEnter={() => setActiveIndex(index)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectResource(r);
                  }}
                  className={`px-3 py-2 text-sm cursor-pointer flex items-center justify-between gap-2 transition ${
                    isActive
                      ? 'bg-orange-50 text-[#C2410C]'
                      : isSelected
                      ? 'bg-gray-50 text-gray-900 font-semibold'
                      : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{r.name}</div>
                    <div className="text-[11px] text-gray-500 truncate">
                      {r.category} • Capacity: {r.capacity} • {r.building}
                    </div>
                  </div>
                  {isSelected && <Check className="w-4 h-4 text-[#F58220] shrink-0" />}
                </li>
              );
            })}
          </ul>,
          document.body
        )}
    </div>
  );
}
