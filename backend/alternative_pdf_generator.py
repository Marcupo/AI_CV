# Alternative PDF Generation using ReportLab
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
from reportlab.lib.units import inch

class AlternativePDFGenerator:
    def __init__(self):
        self.styles = getSampleStyleSheet()
    
    def generate_pdf(self, cv_data: dict, output_path: str):
        """Generate PDF from CV data using ReportLab"""
        doc = SimpleDocTemplate(output_path, pagesize=letter)
        story = []
        
        # Add title
        story.append(Paragraph(cv_data["summary"], self.styles["Title"]))
        story.append(Spacer(1, 0.25*inch))
        
        # Add experiences
        story.append(Paragraph("Experiences", self.styles["Heading2"]))
        story.append(Spacer(1, 0.1*inch))
        
        for exp in cv_data["experiences"]:
            story.append(Paragraph(f"{exp['title']} at {exp['company']}", self.styles["Heading3"]))
            story.append(Paragraph(exp["dates"], self.styles["Normal"]))
            
            for point in exp["description_points"]:
                story.append(Paragraph(f"• {point}", self.styles["Bullet"]))
            
            story.append(Spacer(1, 0.1*inch))
        
        # Add skills
        story.append(Paragraph("Skills", self.styles["Heading2"]))
        story.append(Spacer(1, 0.1*inch))
        
        skills_text = ", ".join(cv_data["skills"])
        story.append(Paragraph(skills_text, self.styles["Normal"]))
        
        doc.build(story)
        return output_path