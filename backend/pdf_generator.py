# PDF Generation with Typst and HTML Template
import os
import subprocess
from pathlib import Path
from typing import Optional
from models import CVData, ExperienceEntry
from datetime import datetime
import jinja2


import json


def _nuclear_sanitize_typst(data_dict: dict) -> dict:
    """Nuclear sanitization: convert to JSON string, strip all angle brackets, parse back."""
    json_str = json.dumps(data_dict)
    json_str = json_str.replace('<', '').replace('>', '')
    return json.loads(json_str)


class TypstPDFGenerator:
    """Generate PDF using Typst"""
    
    def __init__(self, storage_path: str = "./storage"):
        self.storage_path = Path(storage_path)
        self.storage_path.mkdir(parents=True, exist_ok=True)
    
    async def generate(self, cv_data: CVData, filename: str, job_analysis: dict = None) -> Optional[Path]:
        """Generate PDF from CV data using Typst directly (Playwright disabled)"""
        
        # Ensure image resource is available in the storage path for Typst to load
        try:
            image_name = "photo_marco.jpg"
            image_source = Path(__file__).parent / "templates" / image_name
            image_dest = self.storage_path / image_name
            if image_source.exists() and not image_dest.exists():
                import shutil
                shutil.copy(image_source, image_dest)
                print(f"Copied {image_name} to storage for PDF generation")
        except Exception as e:
            print(f"Warning: Could not copy image resource: {e}")

        # Priority: Clean the data to avoid <gmail.com> and other Typst label errors
        try:
            if hasattr(cv_data, "model_dump"):
                sanitized_dict = _nuclear_sanitize_typst(cv_data.model_dump())
            else:
                sanitized_dict = _nuclear_sanitize_typst(cv_data.dict())
            cv_data = CVData(**sanitized_dict)
        except Exception as e:
            print(f"Warning: Could not sanitize CV Data: {e}")

        # Use Typst natively
        try:
            return self._generate_with_typst(cv_data, filename, job_analysis)
        except Exception as e:
            print(f"Error generating PDF with Typst: {e}")
            import traceback
            traceback.print_exc()
            return self._fallback_generate(cv_data, filename)

    def _generate_pdf_sync(self, html_content: str, pdf_path: Path, filename: str) -> Optional[Path]:
        """Synchronous PDF generation using Playwright (running in thread)"""
        try:
            from playwright.sync_api import sync_playwright
            
            with sync_playwright() as p:
                browser = p.chromium.launch()
                page = browser.new_page()
                
                temp_html_path = self.storage_path / f"{filename}_temp.html"
                temp_html_path.write_text(html_content, encoding='utf-8')
                
                # Load the local file
                file_url = f"file:///{temp_html_path.absolute().as_posix()}"
                page.goto(file_url, wait_until="networkidle")
                
                # Generate PDF with A4 format
                page.pdf(path=str(pdf_path), format="A4", print_background=True, margin={"top": "0", "bottom": "0", "left": "0", "right": "0"})
                
                browser.close()
                
                # Cleanup temp file
                if temp_html_path.exists():
                    temp_html_path.unlink()
                
            # Verify file exists and has content
            if pdf_path.exists() and pdf_path.stat().st_size > 100:
                print(f"PDF generated successfully with Playwright: {pdf_path}")
                return pdf_path
            else:
                print("Playwright finished but PDF file missing or empty")
                if pdf_path.exists():
                    pdf_path.unlink()
                return None
        except Exception as e:
            print(f"Sync Playwright generation error: {e}")
            raise e

    def _generate_with_typst(self, cv_data: CVData, filename: str, job_analysis: dict = None) -> Optional[Path]:
        """Generate PDF using Typst as fallback, but with template structure"""
        # Create Typst content that matches the HTML template structure
        typst_content = self._create_typst_content_from_template(cv_data, job_analysis)
        
        # Save Typst file
        typst_file = self.storage_path / f"{filename}.typ"
        typst_file.write_text(typst_content, encoding='utf-8')
        
        # Generate PDF using Typst Python Library
        try:
            import typst
            pdf_path = self.storage_path / f"{filename}.pdf"
            
            # Use typst python library to compile
            typst.compile(str(typst_file), output=str(pdf_path))
            
            if pdf_path.exists() and pdf_path.stat().st_size > 0:
                print(f"PDF generated successfully with Typst template: {pdf_path}")
                return pdf_path
            else:
                print("Typst compilation finished but PDF not found or empty")
                if pdf_path.exists():
                    pdf_path.unlink()
                return self._fallback_generate(cv_data, filename)
                
        except ImportError:
            print("Typst python package not installed (pip install typst)")
            return self._fallback_generate(cv_data, filename)
        except Exception as e:
            print(f"Error generating PDF with Typst: {e}")
            return self._fallback_generate(cv_data, filename)
    
    def _strip_angle_brackets(self, text: str) -> str:
        """Remove surrounding angle brackets from email/URL like <user@example.com> -> user@example.com"""
        if not text:
            return text
        text = text.strip()
        if text.startswith('<') and text.endswith('>'):
            text = text[1:-1]
        return text

    def _escape_typst(self, text: str) -> str:
        """Escape special characters for Typst.
        
        Typst treats <> as label delimiters (e.g. <my-label>), so injecting
        raw angle brackets in content can cause compile errors like
        'label <gmail.com> does not exist'. We strip them first, then
        replace any remaining ones with the Unicode equivalents.
        """
        if not text:
            return text
        # Strip surrounding angle brackets (e.g. from RFC-5321 email format)
        text = self._strip_angle_brackets(text)
        # Escape backslash FIRST, then other special characters
        text = text.replace('\\', '\\\\')  # Escape existing backslashes first
        text = text.replace('#', '\\#')
        text = text.replace('$', '\\$')
        text = text.replace('&', '\\&')
        text = text.replace('_', '\\_')
        text = text.replace('{', '\\{')
        text = text.replace('}', '\\}')
        text = text.replace('[', '\\[')
        text = text.replace(']', '\\]')
        # Replace < and > with Unicode angle-bracket look-alikes to avoid
        # Typst parsing them as label references.
        text = text.replace('<', '\u2039')  # ‹
        text = text.replace('>', '\u203a')  # ›
        text = text.replace('*/', '*\\/')
        return text
    
    def _create_typst_content(self, cv_data: CVData) -> str:
        """Create Typst content from CV data (original method)"""
        
        experiences_content = ""
        for exp in cv_data.experiences:
            # Escape all user content
            title = self._escape_typst(exp.title)
            company = self._escape_typst(exp.company)
            dates = self._escape_typst(exp.date_range)
            points = chr(10).join([f"- {self._escape_typst(point)}" for point in exp.description_bullets])
            
            experiences_content += f"""
#set text(size: 10pt)
#block(breakable: true)[
== {title} | {company} | {dates}

#set par(first-line-indent: 1em)
{points}

#v(8pt)
]
"""
        
        # Escape skills
        skills_content = ""
        for category in cv_data.skills:
            cat_name = self._escape_typst(category.category)
            cat_items = ", ".join([self._escape_typst(item) for item in category.items])
            skills_content += f"- *{cat_name}:* {cat_items}\n"
        
        # Escape summary
        summary = self._escape_typst(cv_data.summary)
        
        typst_template = f"""
#set page(
    paper: "a4",
    margin: (top: 2cm, bottom: 1.5cm, left: 2cm, right: 2cm)
)
#set text(font: "TeX Gyre Termes", size: 11pt)
#set par(leading: 0.6em, first-line-indent: 0em)

#align(center)[
    #text(size: 24pt, weight: "bold")[CV]
    #v(4pt)
    #text(size: 12pt, style: "italic")[ATS Compatible Score: {cv_data.ats_compatibility_score}/100]
]

#v(12pt)

#block(breakable: true)[
== PROFESSIONAL SUMMARY

#set par(justify: true)
{summary}
]

#v(16pt)

#block(breakable: true)[
== EXPERIENCE

{experiences_content}
]

#v(16pt)

#block(breakable: true)[
== SKILLS

#set text(size: 10pt)
{skills_content}
]

#v(16pt)

#align(bottom)[
#text(size: 8pt, fill: gray.lighten(50%))[Generated by AI-Native CV Builder • #datetime.today().display()]
]
"""
        return typst_template

    def _create_typst_content_from_template(self, cv_data: CVData, job_analysis: dict = None) -> str:
        """Create Typst content that matches the HTML template structure"""
        
        # Extract data from job_analysis if available
        # Prioritize cv_data fields as they are the source of truth for the generated CV
        cv_title = cv_data.title if cv_data.title else "Professional CV"
        usp = cv_data.usp if cv_data.usp else (cv_data.summary[:100] + "..." if cv_data.summary else "")
        
        if job_analysis and not cv_data.title:
            cv_title = job_analysis.get('target_title', cv_title)
        if job_analysis and not cv_data.usp:
            usp = job_analysis.get('usp_hook', usp)
        
        # Escape all content for Typst
        cv_title = self._escape_typst(cv_title)
        usp = self._escape_typst(usp)
        summary = self._escape_typst(cv_data.summary)
        
        # Create experiences content
        experiences_content = ""
        for exp in cv_data.experiences:
            title = self._escape_typst(exp.title)
            company = self._escape_typst(exp.company)
            dates = self._escape_typst(exp.date_range)
            
            # Create bullet points
            points = ""
            for point in exp.description_bullets:
                escaped_point = self._escape_typst(point)
                points += f"- {escaped_point}\n"
            
            experiences_content += f"""
#h(1em)
#grid(
    columns: (1.5fr, 2fr, 1fr),
    gutter: 1em,
    [
        #text(weight: "bold")[{title}],
        {company},
        #align(right)[#text(size: 9pt, fill: gray)[{dates}]],
    ]
)

#v(0.5em)
{points}
"""
        
        # Create skills content (matching the template's categories)
        skills_content = ""
        for category in cv_data.skills:
            cat_name = self._escape_typst(category.category)
            skills_content += f"#text(weight: \"bold\")[{cat_name}]\n"
            for item in category.items:
                 escaped_item = self._escape_typst(item)
                 skills_content += f"- {escaped_item}\n"
            skills_content += "#v(0.5em)\n"
        
        # Create the full template
        typst_template = f"""
#set page(
    paper: "a4",
    margin: (top: 2cm, bottom: 1.5cm, left: 2cm, right: 2cm)
)

#set text(font: "TeX Gyre Termes", size: 11pt)
#set par(leading: 0.6em, first-line-indent: 0em)

// Header with photo placeholder and title
#grid(
    columns: (auto, 1fr),
    gutter: 1.5em,
    [
        #image("photo_marco.jpg", width: 110pt, height: 130pt),
        #block([
            #text(size: 24pt, weight: "bold", fill: rgb("#004a99"))[Marco Vlajković],\n
            #v(0.2em)
            #text(size: 16pt, weight: "light", fill: rgb("#4b5563"))[{cv_title}],
        ]),
    ]
)

#v(1em)

// Contact info bar
#box(
    stroke: (top: 2pt + rgb("#004a99"), bottom: 2pt + rgb("#004a99")),
    outset: (y: 0.5em),
    fill: rgb("#f9fafb"),
    width: 100%,
    inset: 1em
)[
    #align(center)[
        #text(size: 9pt, fill: rgb("#374151"))[
            1217 Meyrin | +41 76 693 95 28 | marco.vlajkovic\@gmail.com | linkedin.com/in/marcovlajkovic | Nationalité : Suisse | Permis B | Disponibilité : Immédiate
        ]
    ]
]

#v(1.5em)

// USP section
#box(
    inset: 1.5em,
    fill: rgb("#f9fafb"),
    stroke: (left: 5pt + rgb("#004a99")),
    width: 100%
)[
    #text(style: "italic", size: 11pt)[{usp}]
]

#v(2em)

// Skills section
#text(size: 14pt, weight: "bold", fill: rgb("#004a99"))[Compétences]

#v(0.8em)

#align(left)[
    {skills_content}
]

#pagebreak()

// Experience section
#text(size: 14pt, weight: "bold", fill: rgb("#004a99"))[Expérience professionnelle]

#v(0.8em)

{experiences_content}

// Footer
#align(bottom)[
    #text(size: 8pt, fill: gray)[Generated by AI-Native CV Builder]
]
"""
        return typst_template
    
    def _fallback_generate(self, cv_data: CVData, filename: str) -> Optional[Path]:
        """Fallback PDF generation - GUARANTEED to return a file.
        
        WeasyPrint has been removed from this chain: it requires libgobject-2.0-0
        which is not available on Windows without a complex GTK install. Since
        Playwright (Priority 1) and Typst (Priority 2) are the real PDF engines,
        this fallback goes straight to a plain-text file which always succeeds.
        """
        # Text fallback - THIS MUST ALWAYS SUCCEED
        try:
            text_path = self.storage_path / f"{filename}.txt"
            txt_content = self._create_text_content(cv_data)
            text_path.write_text(txt_content, encoding='utf-8')
            print(f"Text file generated successfully: {text_path}")
            return text_path
        except Exception as e:
            print(f"Error writing text file with UTF-8: {e}, trying with basic ASCII")
            # Last resort: try with ASCII encoding and error replacement
            try:
                text_path = self.storage_path / f"{filename}.txt"
                txt_content = self._create_text_content(cv_data)
                # Replace any problematic characters with ASCII equivalents
                safe_content = txt_content.encode('ascii', errors='replace').decode('ascii')
                text_path.write_text(safe_content, encoding='ascii')
                print(f"Text file generated with ASCII fallback: {text_path}")
                return text_path
            except Exception as final_error:
                # Absolute last resort: create a minimal error file
                print(f"Critical error in text generation: {final_error}")
                try:
                    error_path = self.storage_path / f"{filename}.txt"
                    error_content = f"CV Generation Error\n\nAn error occurred during CV generation.\nPlease contact support.\n\nError: {str(final_error)}"
                    error_path.write_text(error_content, encoding='ascii', errors='ignore')
                    return error_path
                except:
                    # If even this fails, we have a serious filesystem issue
                    print("CRITICAL: Cannot write to filesystem at all")
                    return None
    
    def _create_html_content(self, cv_data: CVData) -> str:
        """Create HTML content for weasyprint"""
        experiences_html = ""
        for exp in cv_data.experiences:
            points = "\n".join([f"<li>{point}</li>" for point in exp.description_bullets])
            experiences_html += f"""
<div style="margin-bottom: 20px;">
    <h3 style="margin: 0; font-size: 14px; font-weight: bold;">{exp.title} // {exp.company} // {exp.date_range}</h3>
    <ul style="margin: 5px 0; font-size: 10px;">{points}</ul>
</div>
"""
        
        skills_html = ""
        for category in cv_data.skills:
            items_html = ", ".join(category.items)
            skills_html += f"<strong>{category.category}:</strong> {items_html}<br>"
        
        return f"""
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <style>
        @page {{ size: A4; margin: 2cm; }}
        body {{ font-family: Arial, sans-serif; font-size: 11px; line-height: 1.4; }}
        h1 {{ font-size: 24px; text-align: center; font-weight: bold; margin-bottom: 5px; }}
        h2 {{ font-size: 16px; font-weight: bold; margin-top: 20px; margin-bottom: 10px; }}
        .score {{ font-size: 12px; font-style: italic; text-align: center; margin-bottom: 20px; }}
        ul {{ padding-left: 20px; margin: 5px 0; }}
        li {{ margin-bottom: 5px; }}
    </style>
</head>
<body>
    <h1>CV</h1>
    <div class="score">ATS Compatible Score: {cv_data.ats_compatibility_score}/100</div>
    
    <h2>PROFESSIONAL SUMMARY</h2>
    <p>{cv_data.summary}</p>
    
    <h2>EXPERIENCE</h2>
    {experiences_html}
    
    <h2>SKILLS</h2>
    <p>{skills_html}</p>
</body>
</html>
"""

    def _create_html_content_from_template(self, cv_data: CVData, job_analysis: dict = None) -> str:
        """Create HTML content using the provided template with Jinja2"""
        # Load the template
        template_dir = Path(__file__).parent / "templates"
        template_file = "cv_template.html"
        
        if not (template_dir / template_file).exists():
            print(f"Template file not found at {template_dir / template_file}, falling back to default HTML")
            return self._create_html_content(cv_data)
        
        try:
            # Set up Jinja2 environment
            env = jinja2.Environment(
                loader=jinja2.FileSystemLoader(str(template_dir)),
                autoescape=jinja2.select_autoescape(['html', 'xml'])
            )
            template = env.get_template(template_file)
            
            # Prepare data for template
            # Use data from CV object first, as it contains the specific generated content
            cv_title = cv_data.title if cv_data.title else "Professional CV"
            usp = cv_data.usp if cv_data.usp else (cv_data.summary[:100] + "..." if cv_data.summary else "")
            
            # If job_analysis provided, it might have metadata, but cv_data should be primary if populated
            if job_analysis and not cv_data.title:
                cv_title = job_analysis.get('target_title', cv_title)
            if job_analysis and not cv_data.usp:
                usp = job_analysis.get('usp_hook', usp)
            
            # Create a context object that matches what the template expects
            # The template uses {{ cv.title }}, {{ cv.usp }}, {{ cv.skills }}, {{ cv.experiences }}
            
            # We wrap the data to provide the expected structure
            class CVContext:
                def __init__(self, data, title, usp_text):
                    self.title = title
                    self.usp = usp_text
                    self.skills = data.skills
                    self.experiences = data.experiences
                    self.education = data.education
                    self.languages = data.languages
                    self.projects = data.projects
                    self.hobbies = data.hobbies
                    self.summary = data.summary
                    self.ats_compatibility_score = data.ats_compatibility_score
            
            cv_context = CVContext(cv_data, cv_title, usp)
            
            # Render the template
            return template.render(cv=cv_context)
            
        except Exception as e:
            print(f"Error rendering template with Jinja2: {e}, falling back to default HTML")
            import traceback
            traceback.print_exc()
            return self._create_html_content(cv_data)
    
    def _create_text_content(self, cv_data: CVData) -> str:
        """Create simple text content"""
        content = f"CV - {cv_data.title}\n"
        content += f"USP: {cv_data.usp}\n"
        content += f"ATS Compatible Score: {cv_data.ats_compatibility_score}/100\n\n"
        
        content += "PROFESSIONAL SUMMARY\n"
        content += f"{cv_data.summary}\n\n"
        
        content += "EXPERIENCE\n"
        for exp in cv_data.experiences:
            content += f"{exp.title} // {exp.company} // {exp.date_range}\n"
            for point in exp.description_bullets:
                content += f"  - {point}\n"
            content += "\n"
        
        if cv_data.education:
            content += "EDUCATION\n"
            for edu in cv_data.education:
                content += f"{edu.degree} - {edu.school} ({edu.year})\n"
                if edu.description:
                    content += f"  {edu.description}\n"
            content += "\n"
            
        content += "SKILLS\n"
        for category in cv_data.skills:
             content += f"{category.category}:\n"
             for item in category.items:
                 content += f" - {item}\n"
        content += "\n"
        
        if cv_data.languages:
            content += "LANGUAGES\n"
            for lang in cv_data.languages:
                content += f"{lang.language}: {lang.proficiency}\n"
            content += "\n"
            
        if cv_data.projects:
            content += "PROJECTS\n"
            for proj in cv_data.projects:
                content += f"{proj.name}" + (f" ({proj.url})" if proj.url else "") + "\n"
                content += f"  {proj.description}\n"
                content += f"  Tech: {', '.join(proj.technologies)}\n"
            content += "\n"
            
        if cv_data.hobbies:
            content += "HOBBIES\n"
            for hobby in cv_data.hobbies:
                content += f"{hobby.name}" + (f": {hobby.description}" if hobby.description else "") + "\n"
            
        return content
