import React from 'react';
import { Calendar as CalendarIcon } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// --- Utility for Tailwind classes ---
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Types ---
type DayStatus = 'present' | 'absent' | 'default' | 'off';

interface AttendanceCalendarProps {
  month?: number; // 0-11 (0 = January)
  year?: number;
  absentDays?: number[]; // Array of dates (e.g., [3, 17, 24])
  presentDays?: number[]; // Array of dates where employee was present
  currentDay?: number; // The day to highlight as "Today"
  className?: string;
}

export const AttendanceCalendar: React.FC<AttendanceCalendarProps> = ({
  month = new Date().getMonth(),
  year = new Date().getFullYear(),
  absentDays = [],
  presentDays = [],
  currentDay = new Date().getDate(),
  className,
}) => {
  // Get month name
  const dateObj = new Date(year, month, 1);
  const monthName = dateObj.toLocaleString('en-US', { month: 'long' });

  // Calculate grid layout
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  
  // getDay() returns 0 for Sunday, 1 for Monday, etc.
  // We want Monday to be 0, Sunday to be 6.
  const firstDayOfMonth = dateObj.getDay();
  const startDayOffset = firstDayOfMonth === 0 ? 6 : firstDayOfMonth - 1;

  // Generate array of days
  const daysArray = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const emptySlots = Array.from({ length: startDayOffset }, (_, i) => i);

  // Helper to determine day status
  const getDayStatus = (day: number): DayStatus => {
    const dayOfWeek = new Date(year, month, day).getDay();
    
    // 0 = Sunday
    if (dayOfWeek === 0) return 'off';
    if (absentDays.includes(day)) return 'absent';
    if (presentDays.includes(day)) return 'present';
    if (day > currentDay) return 'default';
    return 'default';
  };

  return (
    <div className={cn("w-full min-w-0 max-w-none bg-white rounded-2xl p-4 sm:p-6 border border-gray-100 shadow-[0_2px_12px_-3px_rgba(0,0,0,0.06)] font-sans", className)}>
      
      {/* --- Header --- */}
      <div className="flex justify-between items-center mb-4">
        <div className="flex items-center gap-2">
          <div className="flex items-center justify-center w-8 h-8 bg-[#eef2ff] rounded-lg">
            <CalendarIcon className="w-4 h-4 text-[#4f46e5]" />
          </div>
          <h2 className="text-[16px] font-bold text-gray-900">
            {monthName} {year}
          </h2>
        </div>
        <span className="text-[12px] text-gray-400 font-medium">Sundays off</span>
      </div>

      {/* --- Weekday Headers --- */}
      <div className="grid grid-cols-7 gap-1 mb-2">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
          <div key={day} className="text-center text-[11px] font-semibold text-gray-400">
            {day}
          </div>
        ))}
      </div>

      {/* --- Calendar Grid --- */}
      <div className="grid grid-cols-7 gap-1 mb-6">
        {/* Empty slots for days before the 1st */}
        {emptySlots.map((slot) => (
          <div key={`empty-${slot}`} className="h-9 rounded-lg" />
        ))}

        {/* Actual days */}
        {daysArray.map((day) => {
          const status = getDayStatus(day);
          const isToday = day === currentDay;

          return (
            <div
              key={day}
              className={cn(
                "h-9 flex items-center justify-center rounded-lg text-[13px] font-medium transition-all select-none",
                // Status Styles
                status === 'present' && "bg-[#e6f4f7] text-[#0e7490] font-semibold",
                status === 'absent' && "bg-[#eef0fd] text-[#4338ca] font-semibold",
                status === 'off' && "bg-[#f8f9fa] text-gray-400",
                status === 'default' && "text-gray-600 bg-transparent hover:bg-slate-50",
                // Today Override
                isToday && "border-2 border-[#2563eb] text-gray-900 font-bold"
              )}
            >
              {day}
            </div>
          );
        })}
      </div>

      {/* --- Legend --- */}
      <div className="flex items-center gap-4 pt-1">
        <div className="flex items-center gap-1.5">
          <div className="w-[14px] h-[14px] rounded-[4px] border border-[#a5d8e3] bg-[#e6f4f7]" />
          <span className="text-[11px] text-gray-500">Present</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-[14px] h-[14px] rounded-[4px] border border-[#a5aaf0] bg-[#eef0fd]" />
          <span className="text-[11px] text-gray-500">Absent</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-[14px] h-[14px] rounded-[4px] border-2 border-[#2563eb] bg-transparent" />
          <span className="text-[11px] text-gray-500">Today</span>
        </div>
      </div>

    </div>
  );
};
