import { TRPCError } from "@trpc/server";
import z from "zod";
import { PAGINATION } from "@/config/constants";
import { CredentialType } from "@/generated/prisma";
import prisma from "@/lib/db";
import { decrypt, encrypt } from "@/lib/encryption";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";
import { JSON_VALUE_TYPES, SECRET_NAME_REGEX } from "../config";
import { testConnection } from "./test-connection";

// Encrypted values never leave the server.
const publicFields = {
  id: true,
  name: true,
  type: true,
  createdAt: true,
  updatedAt: true,
  userId: true,
} as const;

const validate = (type: CredentialType, name: string, value?: string) => {
  if (type === CredentialType.SECRET && !SECRET_NAME_REGEX.test(name)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "Generic secret names may only contain letters, numbers and underscores",
    });
  }
  if (value !== undefined && JSON_VALUE_TYPES.includes(type)) {
    try {
      JSON.parse(value);
    } catch {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Value must be valid JSON",
      });
    }
  }
};

const isUniqueConflict = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  (error as { code?: string }).code === "P2002";

const uniqueNameError = () =>
  new TRPCError({
    code: "CONFLICT",
    message: "A credential with this name and type already exists",
  });

export const credentialsRouter = createTRPCRouter({
  /** Check a value (or, when `value` is omitted, the stored value of `id`) against its provider. */
  test: protectedProcedure
    .input(
      z.object({
        id: z.string().optional(),
        type: z.enum(CredentialType),
        value: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      let raw = input.value;
      if (!raw) {
        if (!input.id) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Enter a value to test",
          });
        }
        const stored = await prisma.credential.findFirstOrThrow({
          where: { id: input.id, userId: ctx.auth.user.id },
        });
        raw = decrypt(stored.value);
      }
      return testConnection(input.type, raw);
    }),
  create: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1, "Name is required"),
        type: z.enum(CredentialType),
        value: z.string().min(1, "Value is required"),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { name, value, type } = input;
      validate(type, name, value);

      try {
        return await prisma.credential.create({
          select: publicFields,
          data: {
            name,
            userId: ctx.auth.user.id,
            type,
            value: encrypt(value),
          },
        });
      } catch (error) {
        if (isUniqueConflict(error)) throw uniqueNameError();
        throw error;
      }
    }),
  remove: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(({ ctx, input }) => {
      return prisma.credential.delete({
        select: publicFields,
        where: {
          id: input.id,
          userId: ctx.auth.user.id,
        },
      });
    }),
  update: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1, "Name is required"),
        type: z.enum(CredentialType),
        // Omit to keep the stored value.
        value: z.string().min(1).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { id, name, type, value } = input;
      validate(type, name, value);

      try {
        return await prisma.credential.update({
          where: { id, userId: ctx.auth.user.id },
          select: publicFields,
          data: {
            name,
            type,
            ...(value !== undefined ? { value: encrypt(value) } : {}),
          },
        });
      } catch (error) {
        if (isUniqueConflict(error)) throw uniqueNameError();
        throw error;
      }
    }),
  getOne: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(({ ctx, input }) => {
      return prisma.credential.findUniqueOrThrow({
        select: publicFields,
        where: { id: input.id, userId: ctx.auth.user.id },
      });
    }),
  getMany: protectedProcedure
    .input(
      z.object({
        page: z.number().default(PAGINATION.DEFAULT_PAGE),
        pageSize: z
          .number()
          .min(PAGINATION.MIN_PAGE_SIZE)
          .max(PAGINATION.MAX_PAGE_SIZE)
          .default(PAGINATION.DEFAULT_PAGE_SIZE),
        search: z.string().default(""),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { page, pageSize, search } = input;

      const [items, totalCount] = await Promise.all([
        prisma.credential.findMany({
          select: publicFields,
          skip: (page - 1) * pageSize,
          take: pageSize,
          where: {
            userId: ctx.auth.user.id,
            name: {
              contains: search,
              mode: "insensitive",
            },
          },
          orderBy: {
            updatedAt: "desc",
          },
        }),
        prisma.credential.count({
          where: {
            userId: ctx.auth.user.id,
            name: {
              contains: search,
              mode: "insensitive",
            },
          },
        }),
      ]);

      const totalPages = Math.ceil(totalCount / pageSize);
      const hasNextPage = page < totalPages;
      const hasPreviousPage = page > 1;

      return {
        items,
        page,
        pageSize,
        totalCount,
        totalPages,
        hasNextPage,
        hasPreviousPage,
      };
    }),
  getByType: protectedProcedure
    .input(
      z.object({
        type: z.enum(CredentialType),
      }),
    )
    .query(({ input, ctx }) => {
      const { type } = input;

      return prisma.credential.findMany({
        select: publicFields,
        where: { type, userId: ctx.auth.user.id },
        orderBy: {
          updatedAt: "desc",
        },
      });
    }),
});
