# Test Alternative PDF Generation
from alternative_pdf_generator import AlternativePDFGenerator

def test_alternative_pdf():
    """Test PDF generation with ReportLab"""
    generator = AlternativePDFGenerator()
    
    # Sample CV data
    cv_data = {
        "summary": "Senior Python Developer with 6+ years of experience",
        "experiences": [
            {
                "title": "Python Developer",
                "company": "Tech Solutions Inc.",
                "dates": "2020 - Present",
                "description_points": [
                    "Developed RESTful APIs using FastAPI and Django",
                    "Implemented cloud solutions on AWS and GCP",
                    "Led a team of 5 developers on major projects"
                ]
            },
            {
                "title": "Junior Developer",
                "company": "Web Dev Studio",
                "dates": "2018 - 2020",
                "description_points": [
                    "Built responsive web applications",
                    "Collaborated with designers and backend teams",
                    "Implemented CI/CD pipelines"
                ]
            }
        ],
        "skills": ["Python", "Django", "FastAPI", "AWS", "GCP", "Team Leadership", "CI/CD"]
    }
    
    try:
        output_path = generator.generate_pdf(cv_data, "test_cv_alternative.pdf")
        print(f"PDF generated successfully at: {output_path}")
        return True
    except Exception as e:
        print(f"PDF generation failed: {e}")
        return False

if __name__ == "__main__":
    test_alternative_pdf()