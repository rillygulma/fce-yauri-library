
import mongoose, {
  Schema,
  type Model,
  type InferSchemaType,
} from "mongoose";

export type ResourceType =
  | "book"
  | "ebook"
  | "journal"
  | "question-paper"
  | "project";

const ResourceSchema = new Schema(
  {
    resourceType: {
      type: String,
      enum: [
        "book",
        "ebook",
        "journal",
        "question-paper",
        "project",
      ],
      required: true,
      index: true,
    },

    title: {
      type: String,
      trim: true,
      index: true,
    },

    // Journal author
    author: {
      type: String,
      trim: true,
      index: true,
    },

    // Multiple authors for books, e-books and projects
    authors: {
      type: [String],
      default: [],
      index: true,
    },

    subject: {
      type: String,
      trim: true,
      index: true,
    },

    // Journal description
    description: {
      type: String,
      trim: true,
    },

    callNumber: {
      type: String,
      trim: true,
      index: true,
    },

    edition: {
      type: String,
      trim: true,
    },

    publicationYear: {
      type: Number,
    },

    publisher: {
      type: String,
      trim: true,
      index: true,
    },

    isbn: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
      index: true,
    },

    // Physical book copies
    totalCopies: {
      type: Number,
      default: 1,
      min: 1,
    },

    availableCopies: {
      type: Number,
      default: 1,
      min: 0,
      index: true,
    },

    borrowedCopies: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Journal volume
    volume: {
      type: String,
      trim: true,
    },

    // Journal issue
    issue: {
      type: String,
      trim: true,
    },

    // Legacy journal field
    volumeNumber: {
      type: String,
      trim: true,
    },

    // Retained for existing records
    issn: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
      index: true,
    },

    courseCode: {
      type: String,
      trim: true,
      index: true,
    },

    courseTitle: {
      type: String,
      trim: true,
      index: true,
    },

    semester: {
      type: String,
      trim: true,
    },

    session: {
      type: String,
      trim: true,
      index: true,
    },

    college: {
      type: String,
      trim: true,
      index: true,
    },

    department: {
      type: String,
      trim: true,
      index: true,
    },

    graduationYear: {
      type: Number,
    },

    // Book cover image
    coverImage: {
      type: String,
      trim: true,
    },

    // Uploaded PDF URL (Cloudinary)
    digitalFile: {
      type: String,
      trim: true,
    },

    // Download statistics
    downloads: {
      type: Number,
      default: 0,
      min: 0,
    },

    status: {
      type: String,
      enum: ["available", "unavailable"],
      default: "available",
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Text search index
ResourceSchema.index({
  title: "text",
  author: "text",
  authors: "text",
  subject: "text",
  description: "text",
  publisher: "text",
  department: "text",
  courseCode: "text",
  courseTitle: "text",
});

export type IResource = InferSchemaType<typeof ResourceSchema> & {
  _id: mongoose.Types.ObjectId;
};

const Resource: Model<IResource> =
  (mongoose.models.Resource as Model<IResource>) ||
  mongoose.model<IResource>("Resource", ResourceSchema);

export default Resource;
