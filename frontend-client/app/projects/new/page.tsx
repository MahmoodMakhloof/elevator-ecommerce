"use client";

import { ProjectForm } from "@/components/projects/ProjectForm";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  FileText,
  Upload,
  CheckCircle2,
  AlertCircle,
  Lightbulb,
} from "lucide-react";

const tips = [
  {
    icon: FileText,
    title: "Prepare Your BOM",
    description: "Have your Bill of Materials ready with item names, quantities, and specifications.",
  },
  {
    icon: Upload,
    title: "Upload or Enter Manually",
    description: "You can upload an Excel file or enter items one by one through our form.",
  },
  {
    icon: CheckCircle2,
    title: "Be Specific",
    description: "The more details you provide, the more accurate quotes you'll receive from suppliers.",
  },
];

export default function NewProjectPage() {
  return (
    <div className="space-y-8">
      {/* Header */}
      <header className="space-y-4">
        <Badge className="bg-primary/20 text-primary border-primary/30">
          <FileText className="h-3 w-3 mr-1" />
          New Project
        </Badge>
        <h1 className="text-4xl font-bold tracking-tight">
          Create Installation Project
        </h1>
        <p className="text-lg text-muted-foreground max-w-3xl">
          Define your building and elevator specifications. We'll generate a bill of materials 
          and automatically send RFQs to verified suppliers who will compete for your business.
        </p>
      </header>

      {/* Tips Section */}
      <Card className="bg-gradient-to-br from-blue-50 to-blue-100/50 dark:from-blue-950/30 dark:to-blue-900/20 border-blue-200 dark:border-blue-800">
        <CardContent className="p-6">
          <div className="flex items-start gap-3 mb-4">
            <div className="rounded-lg bg-blue-500 p-2">
              <Lightbulb className="h-5 w-5 text-white" />
            </div>
            <div>
              <h3 className="font-semibold text-blue-900 dark:text-blue-100">
                Tips for Creating Your Project
              </h3>
              <p className="text-sm text-blue-700 dark:text-blue-300 mt-1">
                Follow these guidelines to get the best quotes from suppliers
              </p>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-3 mt-4">
            {tips.map((tip) => {
              const Icon = tip.icon;
              return (
                <div key={tip.title} className="flex items-start gap-3">
                  <div className="rounded-lg bg-blue-500/10 p-2 flex-shrink-0">
                    <Icon className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  </div>
                  <div>
                    <p className="font-medium text-sm text-blue-900 dark:text-blue-100">
                      {tip.title}
                    </p>
                    <p className="text-xs text-blue-700 dark:text-blue-300 mt-0.5">
                      {tip.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Form */}
      <ProjectForm />

      {/* Help Section */}
      <Card className="border-2 border-dashed">
        <CardContent className="p-6">
          <div className="flex items-start gap-4">
            <div className="rounded-lg bg-orange-500/10 p-2">
              <AlertCircle className="h-5 w-5 text-orange-500" />
            </div>
            <div>
              <h3 className="font-semibold mb-1">Need Help?</h3>
              <p className="text-sm text-muted-foreground">
                If you're not sure how to structure your BOM or need assistance with specifications, 
                our support team is here to help. Contact us at{" "}
                <a href="mailto:support@elevatex.io" className="text-primary hover:underline">
                  support@elevatex.io
                </a>
                {" "}or call{" "}
                <a href="tel:+201005551212" className="text-primary hover:underline">
                  +20 100 555 1212
                </a>
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}



