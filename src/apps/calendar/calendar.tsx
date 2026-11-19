import { useLayoutEffect, useId, useRef, useState } from "react";
import { CaretLeft, CaretRight, CaretDown } from "@phosphor-icons/react";

const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const monthOptions = monthNames.map((name, index) => ({ name, value: String(index) }));

export default function CalendarApp() {
    const today = new Date();
    const calendarId = useId();
    const scrollRef = useRef<HTMLDivElement>(null);
    const monthRefs = useRef<(HTMLElement | null)[]>([]);
    const requested = useRef({ month: today.getMonth(), day: undefined as number | undefined });
    const [year, setYear] = useState(today.getFullYear());
    const [selectedMonth, setSelectedMonth] = useState(today.getMonth());

    function scrollToMonth(month: number, day?: number) {
        const section = monthRefs.current[month];
        const container = scrollRef.current;
        if (!section || !container) return;
        const top = section.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop;
        const dayCell = day === undefined ? null : section.querySelector('[data-day="' + day + '"]');
        const dayBottom = dayCell ? dayCell.getBoundingClientRect().bottom - section.getBoundingClientRect().top : 0;
        const offset = dayBottom > container.clientHeight ? dayBottom - container.clientHeight / 2 : 0;
        container.scrollTo({ top: top + offset, behavior: 'instant' });
    }

    useLayoutEffect(() => {
        scrollToMonth(requested.current.month, requested.current.day);
    }, [year]);

    function handleScroll(event: React.UIEvent<HTMLDivElement>) {
        const top = event.currentTarget.getBoundingClientRect().top + 2;
        let month = 0;
        for (const [index, section] of monthRefs.current.entries()) {
            if (!section || section.getBoundingClientRect().top > top) break;
            month = index;
        }
        setSelectedMonth(month);
    }

    function handleMonthChange(event: React.ChangeEvent<HTMLSelectElement>) {
        const month = Number(event.target.value);
        setSelectedMonth(month);
        scrollToMonth(month);
    }

    function changeYear(nextYear: number, month = selectedMonth, day?: number) {
        setSelectedMonth(month);
        if (nextYear === year) {
            scrollToMonth(month, day);
            return;
        }
        requested.current = { month, day };
        setYear(nextYear);
    }

    return (
        <div className="flex h-full w-full min-w-0 flex-col overflow-hidden bg-white">
            <header className="shrink-0 border-b border-slate-200 bg-white px-4 py-3 sm:px-8 sm:py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                        <Select name="month" value={String(selectedMonth)} options={monthOptions} onChange={handleMonthChange} />
                        <button onClick={() => changeYear(today.getFullYear(), today.getMonth(), today.getDate())} type="button" className="rounded-full border border-gray-200 bg-white px-3 py-1.5 text-sm font-medium text-gray-900 hover:bg-gray-100 lg:px-5 lg:py-2.5">
                            Today
                        </button>
                    </div>
                    <div className="flex w-fit items-center justify-between">
                        <button type="button" onClick={() => changeYear(year - 1)} aria-label="Previous year" className="rounded-full border border-slate-300 p-1 transition-colors hover:bg-slate-100 sm:p-2">
                            <CaretLeft className="size-5 text-slate-800" weight="bold" aria-hidden />
                        </button>
                        <h1 className="min-w-16 text-center text-lg font-bold text-black sm:min-w-20 sm:text-xl">{year}</h1>
                        <button type="button" onClick={() => changeYear(year + 1)} aria-label="Next year" className="rounded-full border border-slate-300 p-1 transition-colors hover:bg-slate-100 sm:p-2">
                            <CaretRight className="size-5 text-slate-800" weight="bold" aria-hidden />
                        </button>
                    </div>
                </div>
            </header>
            <div ref={scrollRef} onScroll={handleScroll} className="scrollbar-hide calendar-container min-h-0 flex-1 overflow-y-auto [container-type:size]">
                {monthNames.map((name, month) => {
                    const firstWeekday = new Date(year, month, 1).getDay();
                    const dayCount = new Date(year, month + 1, 0).getDate();
                    const cellCount = Math.ceil((firstWeekday + dayCount) / 7) * 7;
                    const headingId = calendarId + '-month-' + month;
                    return (
                        <section key={month} aria-labelledby={headingId} ref={element => { monthRefs.current[month] = element; }}
                            className="border-b border-slate-200 px-4 pt-5 pb-7 last:min-h-[100cqh] last:border-b-0 sm:px-8 sm:pt-7 sm:pb-9">
                            <h2 id={headingId} className="mb-3 text-[clamp(1.55rem,4cqw,2.4rem)] leading-tight font-semibold tracking-tight text-slate-900">{name}</h2>
                            <div className="mb-2 grid grid-cols-7 gap-1 border-b border-slate-200 pb-2 text-center text-xs font-medium text-slate-500 sm:gap-2 sm:text-sm">
                                {daysOfWeek.map(day => <span key={day}>{day}</span>)}
                            </div>
                            <div className="grid grid-cols-7 gap-1 sm:gap-2">
                                {Array.from({ length: cellCount }, (_, index) => {
                                    const day = index - firstWeekday + 1;
                                    if (day < 1 || day > dayCount) return <div key={index} aria-hidden="true" className="aspect-square rounded-xl border border-slate-100 bg-slate-50 sm:rounded-2xl lg:rounded-3xl" />;
                                    const isToday = year === today.getFullYear() && month === today.getMonth() && day === today.getDate();
                                    return (
                                        <div key={index} data-day={day} aria-current={isToday ? 'date' : undefined}
                                            className={'aspect-square rounded-xl border p-1 text-xs font-medium transition-colors sm:rounded-2xl sm:p-2 sm:text-sm lg:rounded-3xl lg:text-base ' +
                                                (isToday ? 'border-orange-400 bg-orange-400 font-semibold text-white' : 'border-slate-200 text-slate-800 hover:bg-slate-50')}>
                                            <span className="flex size-5 items-center justify-center sm:size-6 lg:size-8">{day}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        </section>
                    );
                })}
            </div>
        </div>
    );
}

export interface SelectProps {
    name: string;
    value: string;
    label?: string;
    options: { 'name': string, 'value': string }[];
    onChange: (_event: React.ChangeEvent<HTMLSelectElement>) => void;
    className?: string;
}

export const Select = ({ name, value, label, options = [], onChange, className }: SelectProps) => {
    const selectId = useId();
    return (
        <div className={`relative ${className ?? ''}`}>
            {label && (
                <label htmlFor={selectId} className="mb-2 block font-medium text-slate-800">
                    {label}
                </label>
            )}
            <select
                id={selectId}
                aria-label={label ? undefined : name}
                name={name}
                value={value}
                onChange={onChange}
                className="appearance-none rounded-full border border-gray-300 outline-none bg-white py-1.5 pl-2 pr-6 text-sm font-medium text-gray-900 hover:bg-gray-100 sm:rounded-full sm:py-2.5 sm:pl-3 sm:pr-8"
                required
            >
                {options.map((option) => (
                    <option key={option.value} value={option.value}>
                        {option.name}
                    </option>
                ))}
            </select>
            <span className="pointer-events-none absolute inset-y-0 right-0 ml-3 flex items-center pr-1 sm:pr-2">
                <CaretDown className="size-5 text-slate-600" weight="bold" />
            </span>
        </div>
    );
};
