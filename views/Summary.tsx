import React, { useState, useEffect } from 'react';
import { Language } from '../types';
import { storageService } from '../services/storage';
import { TRANSLATIONS } from '../constants';
import { Download, RefreshCw, Search, Loader2 } from 'lucide-react';
import * as XLSX from 'xlsx';

interface Props {
  lang: Language;
}

export const Summary: React.FC<Props> = ({ lang }) => {
  const t = TRANSLATIONS[lang];
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const summary = await storageService.getSummary();
      setData(summary || []);
    } catch (e) {
      console.error(e);
      alert('Failed to load summary data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleExport = () => {
    if (data.length === 0) return;
    try {
      const wb = XLSX.utils.book_new();

      // Group by Department
      const depts = new Set(data.map(d => lang === 'en' ? d.dept_en : d.dept_ar));
      
      depts.forEach(deptName => {
        const deptRows = data.filter(d => (lang === 'en' ? d.dept_en : d.dept_ar) === deptName);
        if (deptRows.length === 0) return;

        // Group by Course within Department
        const coursesMap = new Map<string, any[]>();
        deptRows.forEach(row => {
          const courseName = lang === 'en' ? row.course_en : row.course_ar;
          if (!coursesMap.has(courseName)) coursesMap.set(courseName, []);
          coursesMap.get(courseName)?.push(row);
        });

        // Build the grids for this sheet
        let maxRows = 0;
        const grids: any[] = [];

        coursesMap.forEach((sections, courseName) => {
          // Sort sections by number
          sections.sort((a, b) => a.section - b.section);
          
          // Get students for each section
          const columns = sections.map(sec => sec.students || []);
          const courseMax = Math.max(...columns.map(c => c.length));
          if (courseMax > maxRows) maxRows = courseMax;

          grids.push({
            courseName,
            sections,
            columns
          });
        });

        // Initialize sheet array
        // Rows needed: Header (Course Name) + SubHeader (Section #) + Data Rows
        const totalRows = 2 + maxRows;
        const sheet: any[][] = Array.from({ length: totalRows }, () => []);
        const merges: any[] = [];
        let currentCol = 0;

        grids.forEach(grid => {
          const sectionCount = grid.sections.length;
          
          // 1. Course Header (Merged)
          sheet[0][currentCol] = grid.courseName;
          if (sectionCount > 1) {
            merges.push({
              s: { r: 0, c: currentCol },
              e: { r: 0, c: currentCol + sectionCount - 1 }
            });
          }

          // 2. Section Headers and Student Data
          grid.sections.forEach((sec: any, idx: number) => {
            const actualCol = currentCol + idx;
            
            // Section Header
            sheet[1][actualCol] = lang === 'en' 
              ? `Section ${sec.section}` 
              : `شعبة ${sec.section}`;
            
            // Student Rows
            const students = grid.columns[idx];
            students.forEach((st: any, rowIdx: number) => {
              // Format: UID | Major (as requested)
              sheet[2 + rowIdx][actualCol] = `${st.university_id} | ${st.major}`;
            });
          });

          // Move cursor for next course (No spacing, as requested)
          currentCol += sectionCount;
        });

        const ws = XLSX.utils.aoa_to_sheet(sheet);
        if (merges.length > 0) ws['!merges'] = merges;
        
        // Auto-width columns
        ws['!cols'] = Array(currentCol).fill({ wch: 25 });

        // Clean sheet name
        const cleanName = deptName.replace(/[\\/?*[\]]/g, '').substring(0, 31);
        XLSX.utils.book_append_sheet(wb, ws, cleanName);
      });

      XLSX.writeFile(wb, 'HTU_Schedule.xlsx');
    } catch (err) {
      console.error(err);
      alert('Export failed. See console.');
    }
  };

  const filtered = data.filter((item) => {
    const q = searchTerm.toLowerCase();
    return (
      (item.course_en || '').toLowerCase().includes(q) ||
      (item.course_ar || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="bg-white p-6 rounded-lg shadow-md border-t-4 border-red-600">
      <div className="flex justify-between items-center mb-6 flex-wrap gap-4">
        <h2 className="text-2xl font-bold text-slate-800">{t.sum_title}</h2>

        <div className="flex gap-2 items-center flex-1 justify-end">
          <div className="relative max-w-xs w-full mr-2">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search size={16} className="text-gray-400" />
            </div>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t.ph_search_course}
              className="pl-10 pr-3 py-2 w-full border border-gray-300 rounded text-sm focus:ring-2 focus:ring-red-500 focus:outline-none"
            />
          </div>

          <button
            onClick={loadData}
            disabled={loading}
            className="bg-gray-100 text-gray-700 px-4 py-2 rounded flex items-center gap-2 hover:bg-gray-200 disabled:opacity-50"
          >
            <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
          </button>

          <button
            onClick={handleExport}
            disabled={loading || data.length === 0}
            className="bg-green-600 text-white px-4 py-2 rounded flex items-center gap-2 hover:bg-green-700 shadow-sm disabled:bg-gray-400"
          >
            <Download size={18} />
            {t.btn_export}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-10">
          <Loader2 className="animate-spin h-10 w-10 text-red-600 mx-auto mb-2" />
          <p className="text-gray-500">Loading data...</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-100 text-slate-600 border-b-2 border-red-100">
                <th className="p-3 text-red-800">{t.col_dept}</th>
                <th className="p-3 text-red-800">{t.col_course}</th>
                <th className="p-3 text-red-800">#</th>
                <th className="p-3 text-red-800">{t.col_cap}</th>
                <th className="p-3 text-red-800">{t.col_enrolled}</th>
                <th className="p-3 w-1/3 text-red-800">{t.col_students}</th>
              </tr>
            </thead>
            <tbody className="text-sm">
              {filtered.map((row) => (
                <tr key={row.id} className="border-b hover:bg-gray-50">
                  <td className="p-3 font-semibold text-gray-700">
                    {lang === 'en' ? row.dept_en : row.dept_ar}
                  </td>
                  <td className="p-3 font-medium">
                    {lang === 'en' ? row.course_en : row.course_ar}
                  </td>
                  <td className="p-3 text-center">{row.section}</td>
                  <td className="p-3 text-center">{row.capacity}</td>
                  <td className="p-3 text-center font-bold text-red-600">
                    {row.enrolled}
                  </td>
                  <td className="p-3 text-gray-500 text-xs">
                    {row.students?.length
                      ? row.students.map((s: any) => s.name).join(', ')
                      : '-'}
                  </td>
                </tr>
              ))}

              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-4 text-center text-gray-400 italic">
                    No courses found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};